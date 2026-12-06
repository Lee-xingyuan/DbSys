package com.example.cinema.movie

import com.example.cinema.common.badRequest
import com.example.cinema.common.notFound
import org.springframework.beans.factory.annotation.Value
import org.springframework.core.io.FileSystemResource
import org.springframework.stereotype.Component
import org.springframework.web.multipart.MultipartFile
import java.io.IOException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.util.Locale
import java.util.UUID
import javax.imageio.ImageIO
import javax.imageio.stream.MemoryCacheImageInputStream

const val MOVIE_POSTER_URL_PREFIX = "/images/posters/"

@Component
class MoviePosterStorage(@Value("\${cinema.poster-directory}") directory: String) {
    private val root = Path.of(directory).toAbsolutePath().normalize()
    private val posterName = Regex("[0-9a-f-]{36}\\.(jpg|png)")

    fun <T> withStoredPoster(file: MultipartFile, saveMovie: (String) -> T): T {
        val extension = imageExtension(file)
        Files.createDirectories(root)
        val name = "${UUID.randomUUID()}.$extension"
        val target = root.resolve(name)
        val temporary = Files.createTempFile(root, ".poster-", ".tmp")
        try {
            file.inputStream.use { Files.copy(it, temporary, StandardCopyOption.REPLACE_EXISTING) }
            Files.move(temporary, target)
        } finally {
            Files.deleteIfExists(temporary)
        }
        return try {
            saveMovie(MOVIE_POSTER_URL_PREFIX + name)
        } catch (ex: Exception) {
            runCatching { Files.deleteIfExists(target) }.onFailure(ex::addSuppressed)
            throw ex
        }
    }

    fun load(name: String): FileSystemResource {
        if (!posterName.matches(name)) notFound("海报不存在")
        val file = root.resolve(name)
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) notFound("海报不存在")
        return FileSystemResource(file)
    }

    private fun imageExtension(file: MultipartFile): String {
        if (file.isEmpty) badRequest("INVALID_POSTER", "请选择一个非空海报文件")
        try {
            return file.inputStream.use { input ->
                MemoryCacheImageInputStream(input).use { imageInput ->
                    val reader = ImageIO.getImageReaders(imageInput).asSequence().firstOrNull()
                        ?: badRequest("INVALID_POSTER", "海报须为有效的 JPG 或 PNG 图片")
                    try {
                        val extension = when (reader.formatName.lowercase(Locale.ROOT)) {
                            "jpeg" -> "jpg"
                            "png" -> "png"
                            else -> badRequest("INVALID_POSTER", "海报须为 JPG 或 PNG 图片")
                        }
                        reader.setInput(imageInput, true, true)
                        if (reader.getWidth(0) !in 1..4096 || reader.getHeight(0) !in 1..4096) {
                            badRequest("INVALID_POSTER", "海报的宽和高均不能超过 4096 像素")
                        }
                        reader.read(0).flush()
                        extension
                    } finally {
                        reader.dispose()
                    }
                }
            }
        } catch (_: IOException) {
            badRequest("INVALID_POSTER", "无法读取海报，请选择有效的 JPG 或 PNG 图片")
        }
    }
}
