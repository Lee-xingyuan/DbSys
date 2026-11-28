package com.example.cinema.report

import com.example.cinema.common.*
import java.math.BigDecimal
import java.time.*

class FinanceRow{
    var businessDate=LocalDate.MIN;
    var attempts=0L;
    var successes=0L;
    var soldTickets=0L;
    var paid=BigDecimal.ZERO;
    var refunded=BigDecimal.ZERO
}

class RankingRow {
    var movieId=0L; var title=""; var paid=BigDecimal.ZERO; var refunded=BigDecimal.ZERO
}

class OccupancyRow {
    var screeningId=0L; var capacity=0L; var sold=0L
}

data class FinanceResponse(
    val cinemaId: Long,
    val businessDate: LocalDate,
    val attempts: Long,
    val successes: Long,
    val failures: Long,
    val successRate: String?,
    val soldTickets: Long,
    val paidAmount: String,
    val refundAmount: String,
    val netAmount: String
)

data class RankingResponse(
    val movieId: Long,
    val movieTitle: String,
    val paidAmount: String,
    val refundAmount: String,
    val netAmount: String
)

data class OccupancyResponse(
    val screeningId: Long,
    val capacity: Long,
    val sold: Long,
    val occupancyRate: String?
)

data class OccupancySummary(
    val capacity: Long,
    val sold: Long,
    val occupancyRate: String?
)

data class OccupancyReport(
    val screenings: PageResponse<OccupancyResponse>,
    val total: OccupancySummary
)