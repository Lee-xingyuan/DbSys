package com.example.cinema.movie

import org.springframework.stereotype.Repository

@Repository
class MovieRepository(private val mapper: MovieMapper) {
    fun findListedMovieById(movieId: Long
    ): MovieDetailResponse? =
        mapper.selectListedMovieById(movieId)

    fun listListedMovies(
        keyword: String?,
        pageSize: Int,
        offset: Long
    ): List<MovieDetailResponse> =
        mapper.selectListedMoviePage(keyword, pageSize, offset)

    fun countListedMovies(keyword: String?
    ): Long = mapper.countListedMovies(keyword)

}