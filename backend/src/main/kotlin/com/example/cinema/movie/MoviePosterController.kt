package com.example.cinema.movie

import com.example.cinema.auth.CinemaPrincipal
import com.example.cinema.common.badRequest
import com.example.cinema.common.getRequestId
import com.example.cinema.common.requireAdminUserId
import jakarta.servlet.http.HttpServletRequest
import jakarta.validation.Valid
import org.springframework.core.io.FileSystemResource
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class MoviePosterController(
    private val movieService: AdminMovieService,
    private val posters: MoviePosterStorage
) {
    private val cropPattern = Regex("(\\d{1,3}),(\\d{1,3}),(\\d{1,3})")

    @PostMapping("/api/admin/movies", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun create(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @Valid @RequestPart("movie") movie: SaveMovieRequest,
        @RequestPart("poster") poster: MultipartFile,
        @RequestParam("posterCrop", required = false) posterCrop: String?,
        request: HttpServletRequest
    ): MovieRow = save(null, principal, movie, poster, posterCrop, request)

    @PutMapping("/api/admin/movies/{id}", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun update(
        @PathVariable("id") id: Long,
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @Valid @RequestPart("movie") movie: SaveMovieRequest,
        @RequestPart("poster") poster: MultipartFile,
        @RequestParam("posterCrop", required = false) posterCrop: String?,
        request: HttpServletRequest
    ): MovieRow = save(id, principal, movie, poster, posterCrop, request)

    @GetMapping(MOVIE_POSTER_URL_PREFIX + "{name}")
    fun image(@PathVariable("name") name: String): ResponseEntity<FileSystemResource> {
        val file = posters.load(name)
        val type = if (name.endsWith(".jpg")) MediaType.IMAGE_JPEG else MediaType.IMAGE_PNG
        return ResponseEntity.ok().contentType(type).body(file)
    }

    private fun save(
        movieId: Long?,
        principal: CinemaPrincipal,
        movie: SaveMovieRequest,
        poster: MultipartFile,
        posterCrop: String?,
        request: HttpServletRequest
    ): MovieRow {
        val actor = requireAdminUserId(principal)
        val fragment = posterCrop?.let(::cropFragment).orEmpty()
        return posters.withStoredPoster(poster) { url ->
            movieService.saveMovie(movieId, movie.copy(posterUrl = url + fragment), actor, getRequestId(request))
        }
    }

    private fun cropFragment(value: String): String {
        val match = cropPattern.matchEntire(value) ?: badRequest("INVALID_POSTER_CROP", "海报取景格式无效")
        val (x, y, zoom) = match.groupValues.drop(1).map(String::toInt)
        if (x !in 0..100 || y !in 0..100 || zoom !in 100..300) {
            badRequest("INVALID_POSTER_CROP", "海报位置须在 0%–100%，缩放须在 100%–300%")
        }
        return "#cinema-crop=$x,$y,$zoom"
    }
}
