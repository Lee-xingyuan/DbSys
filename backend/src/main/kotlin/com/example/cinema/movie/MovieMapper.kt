package com.example.cinema.movie

import org.apache.ibatis.annotations.Mapper
import org.apache.ibatis.annotations.Param

@Mapper
interface MovieMapper {
    fun selectListedMovieById(@Param("movieId") movieId: Long): MovieDetailResponse?

    fun selectListedMoviePage(
        @Param("keyword") keyword: String?,
        @Param("pageSize") pageSize: Int,
        @Param("offset") offset: Long
    ): List<MovieDetailResponse>

    fun countListedMovies(@Param("keyword") keyword: String?): Long
}