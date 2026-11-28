package com.example.cinema.report

import com.example.cinema.common.*
import java.time.*
import org.apache.ibatis.annotations.*

@Mapper
interface ReportMapper {

    fun selectFinanceDailyStatistics(
        @Param("cinemaId") cinemaId: Long,
        @Param("eventTimeFromInclusive") eventTimeFromInclusive: LocalDateTime,
        @Param("eventTimeToExclusive") eventTimeToExclusive: LocalDateTime
    ): List<FinanceRow>

    fun selectMovieRevenueRankingPage(
        @Param("cinemaId") cinemaId: Long,
        @Param("eventTimeFromInclusive") eventTimeFromInclusive: LocalDateTime,
        @Param("eventTimeToExclusive") eventTimeToExclusive: LocalDateTime,
        @Param("pageRequest") pageRequest: PageRequest
    ): List<RankingRow>

    fun countMoviesWithFinancialEvents(
        @Param("cinemaId") cinemaId: Long,
        @Param("eventTimeFromInclusive") eventTimeFromInclusive: LocalDateTime,
        @Param("eventTimeToExclusive") eventTimeToExclusive: LocalDateTime
    ): Long

    fun selectScreeningOccupancyPage(
        @Param("cinemaId") cinemaId: Long,
        @Param("startsAtFromInclusive") startsAtFromInclusive: LocalDateTime,
        @Param("startsAtToExclusive") startsAtToExclusive: LocalDateTime,
        @Param("pageRequest") pageRequest: PageRequest
    ): List<OccupancyRow>

    fun countScreeningsForOccupancy(
        @Param("cinemaId") cinemaId: Long,
        @Param("startsAtFromInclusive") startsAtFromInclusive: LocalDateTime,
        @Param("startsAtToExclusive") startsAtToExclusive: LocalDateTime
    ): Long

    fun selectScreeningOccupancyTotals(
        @Param("cinemaId") cinemaId: Long,
        @Param("startsAtFromInclusive") startsAtFromInclusive: LocalDateTime,
        @Param("startsAtToExclusive") startsAtToExclusive: LocalDateTime
    ): OccupancyRow
}