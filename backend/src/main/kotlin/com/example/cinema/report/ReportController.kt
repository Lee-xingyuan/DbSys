package com.example.cinema.report

import com.example.cinema.auth.CinemaPrincipal
import com.example.cinema.common.*
import java.time.*
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/api/admin/reports")
class ReportController(private val reportService: ReportService
) {
    @GetMapping("/finance")
    fun getFinanceDailyStatistics(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam cinemaId: Long,
        @RequestParam(name = "from") fromDate: LocalDate,
        @RequestParam(name = "to") toDate: LocalDate
    ): List<FinanceResponse> {
        requireAdminUserId(principal);
        return reportService.getFinanceDailyStatistics(cinemaId,DateWindow(fromDate,toDate))
    }

    @GetMapping("/movie-ranking")
    fun listMovieRevenueRanking(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam cinemaId: Long,
        @RequestParam(name = "from") fromDate: LocalDate,
        @RequestParam(name = "to") toDate: LocalDate,
        @RequestParam(defaultValue="1") page: Int,
        @RequestParam(defaultValue="20") pageSize: Int
    ): PageResponse<RankingResponse> {
        requireAdminUserId(principal);
        return reportService.listMovieRevenueRanking(cinemaId,DateWindow(fromDate,toDate),PageRequest(page,pageSize))
    }

    @GetMapping("/occupancy")
    fun getScreeningOccupancyReport(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam cinemaId: Long,
        @RequestParam(name = "from") fromDate: LocalDate,
        @RequestParam(name = "to") toDate: LocalDate,
        @RequestParam(defaultValue="1") page: Int,
        @RequestParam(defaultValue="20") pageSize: Int
    ): OccupancyReport {
        requireAdminUserId(principal);
        return reportService.getScreeningOccupancyReport(cinemaId,DateWindow(fromDate,toDate),PageRequest(page,pageSize))
    }
}