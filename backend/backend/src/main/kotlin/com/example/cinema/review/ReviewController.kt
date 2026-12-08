package com.example.cinema.review

import com.example.cinema.auth.CinemaPrincipal
import com.example.cinema.common.*
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.*

@RestController
class ReviewController(private val reviewService: ReviewService) {

    @GetMapping("/api/movies/{movieId}/reviews")
    fun listPublicReviews(
        @PathVariable movieId: Long,
        @RequestParam(defaultValue="1") page: Int,
        @RequestParam(defaultValue="20") pageSize: Int
    )=reviewService.listReviews(movieId,"PUBLIC",PageRequest(page,pageSize))

    @GetMapping("/api/movies/{movieId}/rating")
    fun getMovieRating(@PathVariable movieId: Long)=reviewService.getPublicMovieRating(movieId)

    @GetMapping("/api/reviews/me")
    fun getOwnReview(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam(name = "movieId") movieId: Long
    ): ResponseEntity<ReviewResponse> =
        reviewService.getOwnReview(principal.userId,movieId)?.let { ResponseEntity.ok(it) }
            ?: ResponseEntity.noContent().build()

    @PostMapping("/api/movies/{movieId}/reviews")
    fun createReview(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @PathVariable movieId: Long,
        @RequestBody reviewRequest: ReviewInput
    )=reviewService.createReview(principal.userId,movieId,reviewRequest)

    @PutMapping("/api/reviews/{id}")
    fun updateOwnReview(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @PathVariable(name = "id") reviewId: Long,
        @RequestBody reviewRequest: ReviewInput
    )=reviewService.updateOwnReview(principal.userId,reviewId,reviewRequest)

    @GetMapping("/api/admin/reviews")
    fun listAdminReviews(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @RequestParam(required=false) movieId: Long?,
        @RequestParam(required=false) visibility: String?,
        @RequestParam(defaultValue="1") page: Int,
        @RequestParam(defaultValue="20") pageSize: Int
    ): PageResponse<ReviewResponse> {
        requireAdminUserId(principal)
        return reviewService.listReviews(movieId,visibility,PageRequest(page,pageSize))
    }

    @PutMapping("/api/admin/reviews/{id}/visibility")
    fun changeReviewVisibility(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @PathVariable(name = "id") reviewId: Long,
        @RequestBody visibilityRequest: VisibilityInput,
        httpRequest: HttpServletRequest
    )=reviewService.changeReviewVisibility(
        requireAdminUserId(principal),
        reviewId,
        visibilityRequest,
        getRequestId(httpRequest)
    )

    @DeleteMapping("/api/admin/reviews/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun deleteReview(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @PathVariable(name = "id") reviewId: Long,
        @RequestBody deletion: ReviewDeletionInput,
        httpRequest: HttpServletRequest
    ) = reviewService.deleteReview(requireAdminUserId(principal), reviewId, deletion.reason, getRequestId(httpRequest))


}
