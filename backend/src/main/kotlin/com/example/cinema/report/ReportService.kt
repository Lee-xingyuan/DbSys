package com.example.cinema.report

import com.example.cinema.cinema.CinemaRepository
import com.example.cinema.common.*
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class ReportService(
    private val reportRepository: ReportRepository,
    private val cinemaRepository: CinemaRepository
) {
    private fun requireCinemaExists(cinemaId: Long) {
        if(cinemaId<=0)
            badRequest("INVALID_CINEMA","影院编号无效");
        cinemaRepository.mapper.selectCinemaById(cinemaId) ?: notFound("影院不存在")
    }

    @Transactional(readOnly=true)
    fun getFinanceDailyStatistics(cinemaId: Long,dateWindow: DateWindow
    ): List<FinanceResponse> {
        requireCinemaExists(cinemaId);
        val dailyFinanceByDate=reportRepository.mapper.selectFinanceDailyStatistics(cinemaId,dateWindow.start,dateWindow.end)
                .associateBy { it.businessDate }

        return generateSequence(dateWindow.from) { it.plusDays(1) }
            .takeWhile { it<=dateWindow.to }
            .map { businessDate ->
            val dailyFinance=dailyFinanceByDate[businessDate] ?: FinanceRow()
            FinanceResponse(
                cinemaId = cinemaId,
                businessDate = businessDate,
                attempts = dailyFinance.attempts,
                successes = dailyFinance.successes,
                failures = dailyFinance.attempts-dailyFinance.successes,
                successRate = calculatePercentage(dailyFinance.successes,dailyFinance.attempts),
                soldTickets = dailyFinance.soldTickets,
                paidAmount = dailyFinance.paid.asMoney(),
                refundAmount = dailyFinance.refunded.asMoney(),
                netAmount = (dailyFinance.paid-dailyFinance.refunded).asMoney()
            )
        }.toList()
    }

    @Transactional(readOnly=true)
    fun listMovieRevenueRanking(
        cinemaId: Long,
        dateWindow: DateWindow,
        pageRequest: PageRequest
    ): PageResponse<RankingResponse> {
        requireCinemaExists(cinemaId)
        return PageResponse(
            items = reportRepository.mapper.selectMovieRevenueRankingPage(cinemaId,dateWindow.start,dateWindow.end,pageRequest).map { RankingResponse(it.movieId,it.title,it.paid.asMoney(),it.refunded.asMoney(),(it.paid-it.refunded).asMoney()) },
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = reportRepository.mapper.countMoviesWithFinancialEvents(cinemaId,dateWindow.start,dateWindow.end)
        )
    }

    @Transactional(readOnly=true)
    fun getScreeningOccupancyReport(
        cinemaId: Long,
        dateWindow: DateWindow,
        pageRequest: PageRequest
    ): OccupancyReport {
        requireCinemaExists(cinemaId);
        val occupancyTotals=reportRepository.mapper
            .selectScreeningOccupancyTotals(cinemaId,dateWindow.start,dateWindow.end)

        val screeningOccupancies=reportRepository.mapper
            .selectScreeningOccupancyPage(cinemaId,dateWindow.start,dateWindow.end,pageRequest)
            .map {
                OccupancyResponse(it.screeningId,it.capacity,it.sold,calculatePercentage(it.sold,it.capacity))
            }

        return OccupancyReport(
            PageResponse(
            items = screeningOccupancies,
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = reportRepository.mapper
                .countScreeningsForOccupancy(cinemaId,dateWindow.start,dateWindow.end)
            ),
            OccupancySummary(occupancyTotals.capacity,occupancyTotals.sold,calculatePercentage(occupancyTotals.sold,occupancyTotals.capacity))
        )
    }
}