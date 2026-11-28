package com.example.cinema.admin

import com.example.cinema.audit.AuditResponse
import com.example.cinema.auth.CinemaPrincipal
import com.example.cinema.common.*
import com.example.cinema.order.OrderResponse
import java.time.*
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.*

@RestController
class AdminQueryController(private val adminQueryService: AdminQueryService) {

    @GetMapping("/api/admin/orders")
    fun listOrders(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam(required=false) cinemaId: Long?,
        @RequestParam(required=false) status: String?,
        @RequestParam createdDateFrom: LocalDate,
        @RequestParam createdDateTo: LocalDate,
        @RequestParam(defaultValue="1") page: Int,
        @RequestParam(defaultValue="20") pageSize: Int
    ): PageResponse<OrderResponse> {
        requireAdminUserId(principal);
        return adminQueryService
            .listAdminOrders(cinemaId,
                status,
                DateWindow(createdDateFrom,createdDateTo),
                PageRequest(page,pageSize)
            )
    }
    @GetMapping("/api/admin/orders/{id}")
    fun getOrderDetail(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @PathVariable(name = "id") orderId: Long
    ): OrderResponse { requireAdminUserId(principal); return adminQueryService.getAdminOrder(orderId) }
    @GetMapping("/api/admin/audit-logs")
    fun listAuditLogs(@AuthenticationPrincipal principal: CinemaPrincipal,@RequestParam(name = "actorId", required=false) actorUserId: Long?,
                      @RequestParam(required=false) actionType: String?,@RequestParam(name = "from") fromDate: LocalDate,@RequestParam(name = "to") toDate: LocalDate,
                      @RequestParam(defaultValue="1") page: Int,@RequestParam(defaultValue="20") pageSize: Int): PageResponse<AuditResponse> {
        requireAdminUserId(principal); return adminQueryService.listAuditLogs(actorUserId,actionType,DateWindow(fromDate,toDate),PageRequest(page,pageSize))
    }
}