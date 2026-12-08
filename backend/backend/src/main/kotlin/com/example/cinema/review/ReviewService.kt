package com.example.cinema.review

import com.example.cinema.audit.AuditService
import com.example.cinema.common.*
import com.example.cinema.movie.AdminMovieRepository
import com.example.cinema.order.TradeRepository
import java.math.RoundingMode
import java.time.*
import org.springframework.dao.DuplicateKeyException
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional

@Service
class ReviewService(
    private val reviewRepository: ReviewRepository,
    private val tradeRepository: TradeRepository,
    private val movieRepository: AdminMovieRepository,
    private val audit: AuditService,
    private val clock: Clock
) {
    private val reviewMapper get()=reviewRepository.mapper

    fun getOwnReview(userId: Long,movieId: Long
    ): ReviewResponse? {
        if(movieId<=0) badRequest("INVALID_MOVIE_ID","影片编号必须为正数")
        return reviewMapper.selectReviewViewByUserIdAndMovieId(userId,movieId)?.toResponse()
    }

    private fun requireQualifyingOrderId(userId: Long,movieId: Long
    ): Long {
        movieRepository.mapper.selectMovieById(movieId) ?: notFound("影片不存在")
        val qualifyingOrderId=reviewMapper.selectQualifyingOrderId(userId,movieId,getCurrentBusinessTime(clock)) ?: conflict("REVIEW_NOT_ELIGIBLE","需要本人已散场且未退款的已支付订单")
        val order=tradeRepository.lockOrderForOperation(qualifyingOrderId,userId)

        if(order.orderStatus!="PAID" || order.endTimeSnapshot>getCurrentBusinessTime(clock))
            conflict("REVIEW_NOT_ELIGIBLE","观影资格发生变化")
        return qualifyingOrderId
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    fun createReview(
        userId: Long,
        movieId: Long,
        reviewRequest: ReviewInput
    ): ReviewResponse {
        if(reviewRequest.rating !in 1..5)
            badRequest("INVALID_RATING","评分须为1～5")
        val body=trimAndValidateText(reviewRequest.body,500)
        val qualifyingOrderId=requireQualifyingOrderId(userId,movieId)
        val currentTime=getCurrentBusinessTime(clock)
        val review=ReviewRow()
            .also{ it.userId=userId; it.movieId=movieId; it.qualifyingOrderId=qualifyingOrderId; it.rating=reviewRequest.rating; it.body=body; it.publishedAt=currentTime; it.updatedAt=currentTime }

        try {
            checkSingleRowAffected(reviewMapper.insertReview(review))
        }
        catch(e: DuplicateKeyException) {
            conflict("REVIEW_EXISTS","每人每部影片只能发表一条评论")
        }

        return checkNotNull(reviewMapper.selectReviewViewById(review.reviewId)).toResponse()
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    fun updateOwnReview(
        userId: Long,
        reviewId: Long,
        reviewRequest: ReviewInput
    ): ReviewResponse {
        if(reviewRequest.rating !in 1..5)
            badRequest("INVALID_RATING","评分须为1～5")

        val body=trimAndValidateText(reviewRequest.body,500)
        val originalReview=reviewMapper.selectReviewById(reviewId) ?: notFound("评论不存在")

        if(originalReview.userId!=userId)   notFound("评论不存在")
        val qualifyingOrderId=requireQualifyingOrderId(userId,originalReview.movieId)
        val review=reviewMapper.selectReviewByIdForUpdate(reviewId) ?: notFound("评论不存在")
        if(review.userId!=userId) notFound("评论不存在")

        review.rating=reviewRequest.rating
        review.body=body
        review.qualifyingOrderId=qualifyingOrderId
        review.updatedAt=getCurrentBusinessTime(clock)

        // 已锁并核验归属；同秒相同内容返回0也合法
        reviewMapper.updateOwnReview(review)
        return checkNotNull(reviewMapper.selectReviewViewById(reviewId)).toResponse()
    }

    @Transactional(readOnly=true)
    fun listReviews(
        movieId: Long?,
        visibilityStatus: String?,
        pageRequest: PageRequest
    ): PageResponse<ReviewResponse> {
        if(visibilityStatus!=null && visibilityStatus !in listOf("PUBLIC","HIDDEN"))
            badRequest("INVALID_VISIBILITY","可见状态无效")
        if(movieId!=null)   movieRepository.mapper.selectMovieById(movieId) ?: notFound("影片不存在")
        return PageResponse(
            items = reviewMapper.selectReviewPage(movieId,visibilityStatus,pageRequest).map { it.toResponse() },
            page = pageRequest.page,
            pageSize = pageRequest.pageSize,
            total = reviewMapper.countReviews(movieId,visibilityStatus)
        )
    }

    fun getPublicMovieRating(movieId: Long): RatingResponse {
        movieRepository.mapper.selectMovieById(movieId) ?: notFound("影片不存在")
        val ratingSummary=reviewMapper.selectPublicRatingSummaryByMovieId(movieId)
        return RatingResponse(
            ratingSummary.averageRating?.setScale(1,
            RoundingMode.HALF_UP)?.toPlainString(),
            ratingSummary.reviewCount)
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    fun changeReviewVisibility(
        actorUserId: Long,
        reviewId: Long,
        visibilityRequest: VisibilityInput,
        requestId: String
    ): ReviewResponse {
        val actionReason=trimAndValidateText(visibilityRequest.reason,255)
        reviewMapper.selectReviewByIdForUpdate(reviewId) ?: notFound("评论不存在")
        val currentTime=getCurrentBusinessTime(clock)
        reviewMapper.updateReviewVisibility(
            reviewId,
            if(visibilityRequest.visible) "PUBLIC" else "HIDDEN",
            currentTime
        )
        audit.recordAuditLog(
            actorUserId = actorUserId,
            actionType = "REVIEW_VISIBILITY",
            targetType = "REVIEW",
            targetId = reviewId,
            occurredAt = currentTime,
            requestId = requestId,
            changeSummary = if(visibilityRequest.visible) "恢复评论" else "隐藏评论",
            actionReason = actionReason
        )
        return checkNotNull(reviewMapper.selectReviewViewById(reviewId)).toResponse()
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    fun deleteReview(actorUserId: Long, reviewId: Long, reason: String, requestId: String) {
        val actionReason = trimAndValidateText(reason, 255)
        val review = reviewMapper.selectReviewByIdForUpdate(reviewId) ?: notFound("评论不存在")
        checkSingleRowAffected(reviewMapper.deleteReviewById(reviewId))
        audit.recordAuditLog(
            actorUserId = actorUserId,
            actionType = "REVIEW_DELETE",
            targetType = "REVIEW",
            targetId = reviewId,
            occurredAt = getCurrentBusinessTime(clock),
            requestId = requestId,
            changeSummary = "删除评论（影片 #${review.movieId}）",
            actionReason = actionReason
        )
    }
}
