package com.example.cinema.common

import com.example.cinema.admin.AdminQueryMapper
import com.example.cinema.audit.AuditMapper
import com.example.cinema.cinema.CinemaMapper
import com.example.cinema.cinema.CinemaRow
import com.example.cinema.movie.MovieMapper
import com.example.cinema.movie.MovieDetailResponse
import com.example.cinema.movie.AdminMovieMapper
import com.example.cinema.order.CreateOrderInput
import com.example.cinema.order.ExpiryMapper
import com.example.cinema.order.TradeMapper
import com.example.cinema.order.TradeTime
import com.example.cinema.order.calculateOrderRequestDigest
import com.example.cinema.report.ReportMapper
import com.example.cinema.review.ReviewMapper
import com.example.cinema.screening.ScreeningMapper
import java.math.BigDecimal
import java.time.*
import java.util.UUID
import org.apache.ibatis.builder.xml.XMLMapperBuilder
import org.apache.ibatis.session.Configuration
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test

class BackendRulesTest {
    @Test fun shouldEnforcePaymentAndRefundTimeBoundaries() {
        val startsAt=LocalDateTime.of(2030,1,1,20,0)
        assertFalse(TradeTime.canPay(startsAt.minusMinutes(5),startsAt.minusMinutes(5),startsAt))
        assertTrue(TradeTime.canRefund(startsAt.minusMinutes(30).minusSeconds(1),startsAt))
        assertFalse(TradeTime.canRefund(startsAt.minusMinutes(30),startsAt))
        assertEquals(startsAt.minusMinutes(5),TradeTime.calculateExpiresAt(startsAt.minusMinutes(6),startsAt))
        assertEquals(startsAt.minusMinutes(50),TradeTime.calculateExpiresAt(startsAt.minusHours(1),startsAt))
    }
    @Test fun shouldNormalizeOrderDigestAndFormatMoney() {
        val orderRequest=CreateOrderInput(1,1,listOf(9,2),UUID.randomUUID())
        assertEquals(calculateOrderRequestDigest(orderRequest),calculateOrderRequestDigest(orderRequest.copy(screeningSeatIds=listOf(2,9))))
        assertNotEquals(calculateOrderRequestDigest(orderRequest),calculateOrderRequestDigest(orderRequest.copy(revision=2)))
        assertEquals("80.00",BigDecimal("80").asMoney())
        assertThrows(ArithmeticException::class.java) { BigDecimal("80.001").asMoney() }
        assertNull(calculatePercentage(0,0)); assertEquals("25.0",calculatePercentage(50,200))
        assertEquals(366,generateSequence(DateWindow(LocalDate.of(2028,1,1),LocalDate.of(2028,12,31)).from) { it.plusDays(1) }.takeWhile { it.year==2028 }.count())
    }
    @Test fun shouldReuseExistingSharedContracts() {
        val pageRequest=PageRequest(page=2,pageSize=10)
        val result=PageResponse(
            items = listOf("sample"),
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = 31L
        )
        assertEquals(10L,pageRequest.offset)
        assertEquals(2,result.page); assertEquals(10,result.pageSize); assertEquals(31L,result.total)
        val converted=LocalDateTime.of(2030,1,1,20,0).asApiTime()
        assertEquals(ZoneOffset.ofHours(8),converted.offset)
        assertNotNull(MovieDetailResponse::class.java.getConstructor(
            Long::class.javaPrimitiveType,String::class.java,String::class.java,String::class.java,
            Int::class.javaPrimitiveType,String::class.java))
    }
    @Test fun shouldBindMapperParametersWithoutDatabase() {
        val myBatisConfiguration=Configuration().apply { isMapUnderscoreToCamelCase=true }
        listOf(MovieMapper::class.java,AdminMovieMapper::class.java,CinemaMapper::class.java,AuditMapper::class.java,
            ScreeningMapper::class.java,TradeMapper::class.java,ReviewMapper::class.java,AdminQueryMapper::class.java,
            ReportMapper::class.java,ExpiryMapper::class.java).forEach { myBatisConfiguration.addMapper(it) }
        listOf("MovieMapper","ScreeningMapper","TradeMapper","ReviewMapper","AdminQueryMapper","ReportMapper").forEach { mapperName ->
            val resourcePath="mappers/$mapperName.xml"
            val inputStream=checkNotNull(javaClass.classLoader.getResourceAsStream(resourcePath))
            inputStream.use { XMLMapperBuilder(it,myBatisConfiguration,resourcePath,myBatisConfiguration.sqlFragments).parse() }
        }
        // 不同业务语句使用自己的参数名称，避免共用泛化的id/state/start/end。
        val queryCases=listOf(
            "MovieMapper.selectListedMoviePage" to mapOf<String, Any?>(
                "keyword" to null,
                "pageSize" to 20,
                "offset" to 0L
            ),
            "MovieMapper.countListedMovies" to mapOf<String, Any?>(
                "keyword" to null
            ),
            "ScreeningMapper.selectScreeningPage" to mapOf<String, Any?>(
                "movieId" to null,
                "cinemaId" to 1L,
                "startsAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "startsAtToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "includeCancelled" to false,
                "pageRequest" to PageRequest()
            ),
            "ScreeningMapper.countScreenings" to mapOf<String, Any?>(
                "movieId" to null,
                "cinemaId" to 1L,
                "startsAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "startsAtToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "includeCancelled" to false
            ),
            "ScreeningMapper.selectScreeningViewById" to mapOf<String, Any?>(
                "screeningId" to 1L
            ),
            "TradeMapper.selectScreeningSeatsByIdsForUpdate" to mapOf<String, Any?>(
                "screeningId" to 1L,
                "screeningSeatIds" to listOf(1L,2L)
            ),
            "TradeMapper.selectOrderItemsByOrderIds" to mapOf<String, Any?>(
                "orderIds" to listOf(1L,2L)
            ),
            "TradeMapper.selectRefundsByOrderIds" to mapOf<String, Any?>(
                "orderIds" to listOf(1L,2L)
            ),
            "ReviewMapper.selectReviewPage" to mapOf<String, Any?>(
                "movieId" to null,
                "visibilityStatus" to "PUBLIC",
                "pageRequest" to PageRequest()
            ),
            "ReviewMapper.selectReviewViewByUserIdAndMovieId" to mapOf<String, Any?>(
                "userId" to 2L,
                "movieId" to 1L
            ),
            "ReviewMapper.countReviews" to mapOf<String, Any?>(
                "movieId" to null,
                "visibilityStatus" to "PUBLIC"
            ),
            "ReviewMapper.deleteReviewById" to mapOf<String, Any?>("reviewId" to 1L),
            "AdminQueryMapper.selectOrderPageForAdmin" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "orderStatus" to "PAID",
                "createdAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "createdAtToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "pageRequest" to PageRequest()
            ),
            "AdminQueryMapper.countOrdersForAdmin" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "orderStatus" to "PAID",
                "createdAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "createdAtToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            ),
            "AdminQueryMapper.selectAuditLogPage" to mapOf<String, Any?>(
                "actorUserId" to null,
                "actionType" to null,
                "occurredAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "occurredAtToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "pageRequest" to PageRequest()
            ),
            "AdminQueryMapper.countAuditLogs" to mapOf<String, Any?>(
                "actorUserId" to null,
                "actionType" to null,
                "occurredAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "occurredAtToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            ),
            "ReportMapper.selectFinanceDailyStatistics" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "eventTimeFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "eventTimeToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            ),
            "ReportMapper.selectMovieRevenueRankingPage" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "eventTimeFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "eventTimeToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "pageRequest" to PageRequest()
            ),
            "ReportMapper.countMoviesWithFinancialEvents" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "eventTimeFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "eventTimeToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            ),
            "ReportMapper.selectScreeningOccupancyPage" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "startsAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "startsAtToExclusive" to LocalDateTime.of(2030,1,2,0,0),
                "pageRequest" to PageRequest()
            ),
            "ReportMapper.countScreeningsForOccupancy" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "startsAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "startsAtToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            ),
            "ReportMapper.selectScreeningOccupancyTotals" to mapOf<String, Any?>(
                "cinemaId" to 1L,
                "startsAtFromInclusive" to LocalDateTime.of(2030,1,1,0,0),
                "startsAtToExclusive" to LocalDateTime.of(2030,1,2,0,0)
            )
        )
        val mapperPackages=mapOf("MovieMapper" to "movie","ScreeningMapper" to "screening","TradeMapper" to "order",
            "ReviewMapper" to "review","AdminQueryMapper" to "admin","ReportMapper" to "report")
        queryCases.forEach { (statementName,queryParameters) ->
            val mapperName=statementName.substringBefore('.')
            val boundSql=myBatisConfiguration.getMappedStatement("com.example.cinema.${mapperPackages.getValue(mapperName)}.$statementName").getBoundSql(queryParameters)
            assertFalse(boundSql.sql.contains("<foreach")); assertFalse(boundSql.sql.contains("<if")); assertTrue(boundSql.sql.isNotBlank())
            boundSql.parameterMappings.forEach { parameterMapping ->
                val rootName=parameterMapping.property.substringBefore('.')
                assertTrue(queryParameters.containsKey(rootName) || boundSql.hasAdditionalParameter(parameterMapping.property),
                    "参数没有绑定：$statementName / ${parameterMapping.property}")
            }
        }
        val screeningFilters = mapOf(
            "movieId" to 12L, "cinemaId" to 3L,
            "startsAtFromInclusive" to null, "startsAtToExclusive" to null,
            "includeCancelled" to true, "endsAfter" to null, "pageRequest" to PageRequest(page = 2)
        )
        for (statement in listOf("selectScreeningPage", "countScreenings")) {
            val mapperStatement = myBatisConfiguration.getMappedStatement("${ScreeningMapper::class.java.name}.$statement")
            val unrestricted = mapperStatement.getBoundSql(screeningFilters)
            val paging = if (statement == "selectScreeningPage") listOf("pageRequest.pageSize", "pageRequest.offset") else emptyList()
            assertEquals(listOf("movieId", "cinemaId") + paging, unrestricted.parameterMappings.map { it.property })
            assertFalse(unrestricted.sql.contains("s.screening_status = 'SCHEDULED'"))
            assertFalse(unrestricted.sql.contains("s.ends_at >"))

            val defaultListing = mapperStatement.getBoundSql(screeningFilters + ("endsAfter" to LocalDate.of(2030, 1, 1).atStartOfDay()))
            assertEquals(listOf("movieId", "cinemaId", "endsAfter") + paging, defaultListing.parameterMappings.map { it.property })
            assertTrue(defaultListing.sql.contains("s.ends_at >"))

            val dated = mapperStatement.getBoundSql(screeningFilters + mapOf(
                "startsAtFromInclusive" to LocalDate.of(2030, 1, 1).atStartOfDay(),
                "startsAtToExclusive" to LocalDate.of(2030, 1, 2).atStartOfDay(),
                "includeCancelled" to false
            ))
            assertEquals(listOf("startsAtFromInclusive", "startsAtToExclusive", "movieId", "cinemaId") + paging,
                dated.parameterMappings.map { it.property })
            assertTrue(dated.sql.contains("s.screening_status = 'SCHEDULED'"))
        }
        val auditParameters=mapOf(
            "actorUserId" to null, "actionType" to "MOVIE_SAVE", "targetType" to "MOVIE", "targetId" to 1L,
            "occurredAt" to LocalDateTime.of(2030,1,1,0,0), "requestId" to "test-request",
            "changeSummary" to "保存影片", "actionReason" to null
        )
        val auditSql=myBatisConfiguration.getMappedStatement("com.example.cinema.audit.AuditMapper.insert").getBoundSql(auditParameters)
        assertEquals(listOf("actorUserId","actionType","targetType","targetId","occurredAt","requestId","changeSummary","actionReason"),
            auditSql.parameterMappings.map { it.property })
        assertEquals(org.apache.ibatis.type.JdbcType.BIGINT,auditSql.parameterMappings.first().jdbcType)
        assertEquals(org.apache.ibatis.type.JdbcType.VARCHAR,auditSql.parameterMappings.last().jdbcType)
        val cinemaRow=CinemaRow()
        myBatisConfiguration.newMetaObject(cinemaRow).setValue("isActive",true)
        assertTrue(cinemaRow.isActive)
    }
}
