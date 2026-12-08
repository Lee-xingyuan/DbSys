package com.example.cinema.admin

import com.example.cinema.audit.AuditRow
import com.example.cinema.common.*
import com.example.cinema.order.OrderRow
import java.time.*
import org.apache.ibatis.annotations.*

@Mapper
interface AdminQueryMapper {
    fun selectOrderPageForAdmin(
        @Param("cinemaId") cinemaId: Long?,
        @Param("orderStatus") orderStatus: String?,
        @Param("createdAtFromInclusive") createdAtFromInclusive: LocalDateTime,
        @Param("createdAtToExclusive") createdAtToExclusive: LocalDateTime,
        @Param("pageRequest") pageRequest: PageRequest
    ): List<OrderRow>

    fun countOrdersForAdmin(
        @Param("cinemaId") cinemaId: Long?,
        @Param("orderStatus") orderStatus: String?,
        @Param("createdAtFromInclusive") createdAtFromInclusive: LocalDateTime,
        @Param("createdAtToExclusive") createdAtToExclusive: LocalDateTime
    ): Long

    fun selectAuditLogPage(
        @Param("actorUserId") actorUserId: Long?,
        @Param("actionType") actionType: String?,
        @Param("occurredAtFromInclusive") occurredAtFromInclusive: LocalDateTime,
        @Param("occurredAtToExclusive") occurredAtToExclusive: LocalDateTime,
        @Param("pageRequest") pageRequest: PageRequest
    ): List<AuditRow>

    fun countAuditLogs(
        @Param("actorUserId") actorUserId: Long?,
        @Param("actionType") actionType: String?,
        @Param("occurredAtFromInclusive") occurredAtFromInclusive: LocalDateTime,
        @Param("occurredAtToExclusive") occurredAtToExclusive: LocalDateTime
    ): Long
}