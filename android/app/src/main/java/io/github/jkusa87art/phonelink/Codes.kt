package io.github.jkusa87art.phonelink

import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.NotFoundException
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import org.json.JSONObject

/** Kody QR i kreskowe (EAN, Code 128, Data Matrix…) z biblioteki ZXing, bez internetu. */
object Codes {
    private val reader = MultiFormatReader().apply {
        setHints(mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.AZTEC, BarcodeFormat.PDF_417, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF, BarcodeFormat.CODABAR)))
    }
    @Synchronized fun read(gray: ByteArray, w: Int, h: Int): String {
        if (w <= 0 || h <= 0 || gray.size < w * h) return ""
        return try { val r = reader.decodeWithState(BinaryBitmap(HybridBinarizer(PlanarYUVLuminanceSource(gray, w, h, 0, 0, w, h, false)))); JSONObject().put("s", r.text).put("f", r.barcodeFormat.name).toString() } catch (_: NotFoundException) { "" } finally { reader.reset() }
    }
}
