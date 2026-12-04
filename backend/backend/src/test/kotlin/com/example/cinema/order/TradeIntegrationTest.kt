package com.example.cinema.order

import com.example.cinema.cinema.CinemaInput
import com.example.cinema.cinema.CinemaService
import com.example.cinema.cinema.HallInput
import com.example.cinema.cinema.LayoutInput
import com.example.cinema.cinema.SeatInput
import com.example.cinema.common.BusinessException
import com.example.cinema.common.DateWindow
import com.example.cinema.common.asApiTime
import com.example.cinema.common.asMoney
import com.example.cinema.common.getCurrentBusinessTime
import com.example.cinema.movie.AdminMovieService
import com.example.cinema.movie.SaveMovieRequest
import com.example.cinema.payment.PaymentTx
import com.example.cinema.refund.RefundTx
import com.example.cinema.report.ReportService
import com.example.cinema.screening.ScreeningInput
import com.example.cinema.screening.ScreeningService
import java.math.BigDecimal
import java.sql.Statement
import java.time.*
import java.util.UUID
import java.util.concurrent.*
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.support.GeneratedKeyHolder
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource

@SpringBootTest
@ActiveProfiles("test")
class TradeIntegrationTest {
    companion object {
        @JvmStatic @DynamicPropertySource fun configureTestDatasource(registry: DynamicPropertyRegistry) {
            val url=checkNotNull(System.getenv("TEST_DB_URL")) { "必须提供独立TEST_DB_URL" }
            val databaseName=url.substringBefore('?').substringAfterLast('/')
            require(databaseName.matches(Regex("[A-Za-z0-9_]+_test"))) { "测试库名必须以_test结尾" }
            registry.add("spring.datasource.url") { url }
            registry.add("spring.datasource.username") { checkNotNull(System.getenv("TEST_DB_USERNAME")) }
            registry.add("spring.datasource.password") { checkNotNull(System.getenv("TEST_DB_PASSWORD")) }
            registry.add("spring.sql.init.mode") { "never" }
            registry.add("mybatis.mapper-locations") { "classpath*:/mappers/**/*.xml" }
            registry.add("mybatis.configuration.map-underscore-to-camel-case") { "true" }
            registry.add("mybatis.configuration.local-cache-scope") { "STATEMENT" }
            registry.add("mybatis.configuration.cache-enabled") { "false" }
        }
    }
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var encoder: PasswordEncoder
    @Autowired lateinit var cinemaService: CinemaService
    @Autowired lateinit var movieService: AdminMovieService
    @Autowired lateinit var screeningService: ScreeningService
    @Autowired lateinit var orderService: OrderService
    @Autowired lateinit var paymentService: PaymentTx
    @Autowired lateinit var refundService: RefundTx
    @Autowired lateinit var reportService: ReportService
    @Autowired lateinit var clock: Clock
    private fun insertTestUser(role: String): Long {
        val generatedKeyHolder=GeneratedKeyHolder()
        jdbcTemplate.update({ connection -> connection.prepareStatement("INSERT INTO app_user(username,password_hash,role,is_active,registered_at) VALUES(?,?,?,1,?)",Statement.RETURN_GENERATED_KEYS).apply {
            setString(1,"t"+UUID.randomUUID().toString().replace("-","").take(25))
            setString(2,checkNotNull(encoder.encode("Test-only-passphrase-123"))); setString(3,role)
            setObject(4,getCurrentBusinessTime(clock))
        } },generatedKeyHolder)
        return checkNotNull(generatedKeyHolder.key).toLong()
    }
    // 不加@Transactional：必须检验多个连接、真实提交、唯一键和锁。
    // 只新增本测试自己的数据，不清表；测试完保留用于核账，使用可丢弃的专用测试库。
    @Test fun shouldPreventDuplicateSeatsAndKeepPaymentRefundConsistent() {
        assertTrue(checkNotNull(jdbcTemplate.queryForObject("SELECT DATABASE()",String::class.java)).endsWith("_test"))
        val adminUserId=insertTestUser("ADMIN"); val buyerUserIds=listOf(insertTestUser("CUSTOMER"),insertTestUser("CUSTOMER")); val requestId=UUID.randomUUID().toString()
        val cinema=cinemaService.saveCinema(null,CinemaInput("测试影院","测试地址","010-12345678"),adminUserId,requestId)
        val hall=cinemaService.saveHall(cinema.cinemaId,null,HallInput("测试厅"),adminUserId,requestId)
        cinemaService.replaceHallSeatLayout(hall.hallId,LayoutInput(listOf(SeatInput(1,1))),adminUserId,requestId)
        val movie=movieService.saveMovie(null,SaveMovieRequest("测试片","测试简介","剧情",90,  null),adminUserId,requestId)
        movieService.changeMovieListingStatus(movie.movieId,true,adminUserId,requestId)
        val startsAt=getCurrentBusinessTime(clock).plusDays(2).withHour(20).withMinute(0).withSecond(0).asApiTime()
        val screening=screeningService.saveScreening(null,ScreeningInput(movie.movieId,hall.hallId,startsAt,BigDecimal("80.00")),null,adminUserId,requestId)
        val screeningSeatId=screeningService.getScreeningSeatMap(screening.screeningId).seats.single().screeningSeatId
        val gate=CountDownLatch(1); val pool=Executors.newFixedThreadPool(2)
        val results=try {
            val futures=buyerUserIds.map { userId -> pool.submit(Callable {
                gate.await()
                try { userId to orderService.createOrder(userId,CreateOrderInput(screening.screeningId,screening.revision,listOf(screeningSeatId),UUID.randomUUID())) }
                catch(exception: BusinessException) { if(exception.code!="SEAT_CONFLICT") throw exception; userId to null }
            }) }
            gate.countDown(); futures.map { it.get(30,TimeUnit.SECONDS) }
        } finally { pool.shutdownNow() }
        val (userId,order)=results.single { it.second!=null }; val orderId=checkNotNull(order).orderId
        val failedPayment=paymentService.simulateOrderPayment(userId,orderId,PayInput(UUID.randomUUID(),PaymentResult.FAILURE),requestId) as TradeOutcome.Done
        assertEquals("PENDING",failedPayment.response.order.status)
        val paymentRequestKey=UUID.randomUUID()
        val successfulPayment=paymentService.simulateOrderPayment(userId,orderId,PayInput(paymentRequestKey,PaymentResult.SUCCESS),requestId) as TradeOutcome.Done
        assertEquals("PAID",successfulPayment.response.order.status)
        val replayedPayment=paymentService.simulateOrderPayment(userId,orderId,PayInput(paymentRequestKey,PaymentResult.SUCCESS),requestId) as TradeOutcome.Done
        assertEquals(successfulPayment.response.payment?.paymentAttemptId,replayedPayment.response.payment?.paymentAttemptId)
        val refund=refundService.refundOrder(userId,orderId,requestId); assertEquals(refund.refundId,refundService.refundOrder(userId,orderId,requestId).refundId)
        val failedDate=checkNotNull(failedPayment.response.payment).attemptedAt.toLocalDate()
        val paidDate=checkNotNull(successfulPayment.response.payment).attemptedAt.toLocalDate()
        val refundDate=refund.refundedAt.toLocalDate()
        val finance=reportService.getFinanceDailyStatistics(
            cinema.cinemaId,
            DateWindow(minOf(failedDate,paidDate,refundDate),maxOf(failedDate,paidDate,refundDate))
        ).associateBy { it.businessDate }
        assertEquals(2L,finance.values.sumOf { it.attempts }); assertEquals(1L,finance.values.sumOf { it.successes })
        assertEquals(1L,finance.getValue(failedDate).failures)
        assertEquals(1L,finance.getValue(paidDate).soldTickets)
        assertEquals("80.00",finance.getValue(paidDate).paidAmount)
        assertEquals("80.00",finance.getValue(refundDate).refundAmount)
        assertEquals("0.00",finance.values.sumOf { it.netAmount.toBigDecimal() }.asMoney())
        assertEquals("AVAILABLE",screeningService.getScreeningSeatMap(screening.screeningId).seats.single().inventoryStatus)
    }
}