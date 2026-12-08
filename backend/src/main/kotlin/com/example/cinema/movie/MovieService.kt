package com.example.cinema.movie

import com.example.cinema.common.*
import com.example.cinema.review.ReviewService
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class MovieService(
    private val repository: MovieRepository,
    private val reviewService: ReviewService
) {
    @Transactional(readOnly=true)
    fun getMovieDetail(movieId: Long): MovieDetailResponse {
        if(movieId<=0)
            badRequest("INVALID_MOVIE_ID","影片编号必须为正数")
        val movie=repository.findListedMovieById(movieId) ?: notFound("影片未找到或未上架")

        val rating=reviewService.getPublicMovieRating(movieId)
        return movie.copy(averageRating=rating.averageRating,reviewCount=rating.reviewCount)
    }
    fun listMovies(
        keyword: String?,
        page: Int,
        pageSize: Int
    ): PageResponse<MovieSummaryResponse> {
        val pageRequest=PageRequest(page,pageSize)
        if(keyword!=null && keyword.length>120)
            badRequest("INVALID_KEYWORD","关键词超过120字")
        val pattern=keyword?.trim()?.takeIf { it.isNotEmpty() }?.let { "%$it%" }
        val movieRows=repository.listListedMovies(pattern,pageRequest.pageSize,pageRequest.offset)
                        .map { MovieSummaryResponse(it.movieId,it.title,it.genre,it.durationMinutes,it.posterUrl) }

        return PageResponse(movieRows,pageRequest.page,pageRequest.pageSize,repository.countListedMovies(pattern))
    }
}