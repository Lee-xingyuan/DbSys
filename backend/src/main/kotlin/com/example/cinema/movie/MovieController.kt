package com.example.cinema.movie

import com.example.cinema.common.PageResponse
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/movies")
class MovieController(private val movieService: MovieService) {
    @GetMapping("/{movieId}")
    fun getMovieDetail(@PathVariable("movieId") movieId: Long): MovieDetailResponse =
        movieService.getMovieDetail(movieId)

    @GetMapping
    fun listMovies(
        @RequestParam(name = "keyword", required = false) keyword: String?,
        @RequestParam(name = "page", defaultValue = "1") page: Int,
        @RequestParam(name = "pageSize", defaultValue = "20") pageSize: Int
    ): PageResponse<MovieSummaryResponse> = movieService.listMovies(keyword, page, pageSize)
}