package com.example.cinema.audit

import com.example.cinema.common.*
import java.time.*


data class AuditResponse(
    val auditLogId: Long,
    val actorUserId:Long?,
    val actionType:String,
    val targetType: String,
    val targetId: Long,
    val occurredAt: OffsetDateTime,
    val requestId:String,
    val changeSummary:String,
    val actionReason:String?
)