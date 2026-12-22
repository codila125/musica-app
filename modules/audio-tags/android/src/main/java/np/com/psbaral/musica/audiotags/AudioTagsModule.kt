package np.com.psbaral.musica.audiotags

import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Reads the titles and artists Android has already found in audio files, which expo-media-library leaves out. */
class AudioTagsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AudioTags")

    AsyncFunction("getTagsAsync") { ids: List<String> -> readTags(ids.map(String::toLong)) }
  }

  private fun readTags(ids: List<Long>): Map<String, Map<String, String>> {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val columns = arrayOf(
      MediaStore.Audio.Media._ID,
      MediaStore.Audio.Media.TITLE,
      MediaStore.Audio.Media.ARTIST
    )
    // The ids are numbers, so they are safe to write into the query, which allows only 999 arguments.
    val selection = "${MediaStore.Audio.Media._ID} IN (${ids.joinToString(",")})"
    val tags = mutableMapOf<String, Map<String, String>>()
    context.contentResolver
      .query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, columns, selection, null, null)
      ?.use { cursor ->
        while (cursor.moveToNext()) {
          val found = mutableMapOf<String, String>()
          cursor.getString(1)?.trim()?.takeIf(String::isNotEmpty)?.let { found["title"] = it }
          cursor.getString(2)?.trim()
            ?.takeIf { it.isNotEmpty() && it != MediaStore.UNKNOWN_STRING }
            ?.let { found["artist"] = it }
          tags[cursor.getLong(0).toString()] = found
        }
      }
    return tags
  }
}
