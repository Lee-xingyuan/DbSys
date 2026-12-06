package com.example.cinema.movie

import com.example.cinema.auth.CinemaPrincipal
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
import org.springframework.web.bind.annotation.RequestPart
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class MoviePosterController(
    private val movieService: AdminMovieService,
    private val posters: MoviePosterStorage
) {
    @PostMapping("/api/admin/movies", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun create(
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @Valid @RequestPart("movie") movie: SaveMovieRequest,
        @RequestPart("poster") poster: MultipartFile,
        request: HttpServletRequest
    ): MovieRow = save(null, principal, movie, poster, request)

    @PutMapping("/api/admin/movies/{id}", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun update(
        @PathVariable("id") id: Long,
        @AuthenticationPrincipal principal: CinemaPrincipal,
        @Valid @RequestPart("movie") movie: SaveMovieRequest,
        @RequestPart("poster") poster: MultipartFile,
        request: HttpServletRequest
    ): MovieRow = save(id, principal, movie, poster, request)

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
        request: HttpServletRequest
    ): MovieRow {
        val actor = requireAdminUserId(principal)
        return posters.withStoredPoster(poster) { url ->
            movieService.saveMovie(movieId, movie.copy(posterUrl = url), actor, getRequestId(request))
        }
    }
}
