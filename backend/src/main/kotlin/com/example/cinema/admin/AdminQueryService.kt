package com.example.cinema.admin

import com.example.cinema.audit.AuditResponse
import com.example.cinema.cinema.CinemaRepository
import com.example.cinema.common.*
import com.example.cinema.order.OrderResponse
import com.example.cinema.order.TradeRepository
import com.example.cinema.order.validateOrderStatus
import java.time.*
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class AdminQueryService(
    private val adminQueryRepository: AdminQueryRepository,
    private val tradeRepository: TradeRepository,
    private val cinemaRepository: CinemaRepository,
    private val clock: Clock
) {

    @Transactional(readOnly=true)
    fun listAdminOrders(
        cinemaId: Long?,
        orderStatus: String?,
        dateWindow: DateWindow,
        pageRequest: PageRequest
    ): PageResponse<OrderResponse> {

        validateOrderStatus(orderStatus)
        if(cinemaId!=null)
            cinemaRepository.mapper.selectCinemaById(cinemaId) ?: notFound("影院不存在")

        val rows=adminQueryRepository.mapper
            .selectOrderPageForAdmin(cinemaId,orderStatus,dateWindow.start,dateWindow.end,pageRequest)

        return PageResponse(
            items = tradeRepository.buildOrderResponses(rows,getCurrentBusinessTime(clock)),
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = adminQueryRepository.mapper.countOrdersForAdmin(cinemaId,orderStatus,dateWindow.start,dateWindow.end)
        )
    }

    @Transactional(readOnly=true)
    fun getAdminOrder(orderId: Long
        )=tradeRepository.getOrderResponseById(orderId,getCurrentBusinessTime(clock))

    @Transactional(readOnly=true)
    fun listAuditLogs(
        actorUserId: Long?,
        actionType: String?,
        dateWindow: DateWindow,
        pageRequest: PageRequest
    ): PageResponse<AuditResponse> {
        val allowed=setOf("MOVIE_SAVE","MOVIE_LISTING","CINEMA_SAVE","HALL_SAVE","CINEMA_DEACTIVATE","HALL_DEACTIVATE","SEAT_LAYOUT",
            "SCREENING_CREATE","SCREENING_UPDATE","SCREENING_CANCEL","REVIEW_VISIBILITY","REVIEW_DELETE","SIMULATED_PAYMENT","REFUND")

        if(actionType!=null && actionType !in allowed)
            badRequest("INVALID_ACTION","未知审计操作")
        if(actorUserId!=null && actorUserId<=0)
            badRequest("INVALID_ACTOR","操作者编号需为正数")
        val rows=adminQueryRepository.mapper
                .selectAuditLogPage(
                    actorUserId,
                    actionType,
                    dateWindow.start,
                    dateWindow.end,
                    pageRequest
                ).map { AuditResponse(
                it.auditLogId,
                it.actorUserId,
                it.actionType,
                it.targetType,
                it.targetId,
                it.occurredAt.asApiTime(),
                it.requestId,
                it.changeSummary,
                it.actionReason
                ) }
        return PageResponse(
            items = rows,
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = adminQueryRepository.mapper.countAuditLogs(actorUserId,actionType,dateWindow.start,dateWindow.end)
        )
    }
}
