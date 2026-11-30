package lk.wasantha.hardware.quote;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.web.multipart.MultipartFile;

final class ListPhoto {
    private ListPhoto() {}

    // Decode the raster and re-encode it so private camera metadata never enters storage.
    static byte[] read(MultipartFile file) {
        if (file == null) return null;
        if (file.isEmpty() || file.getSize() > 4L * 1024 * 1024) throw QuoteProblem.invalid("Choose a JPEG or PNG up to 4 MB.");
        try (var stream = new MemoryCacheImageInputStream(file.getInputStream())) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw badImage();
            var reader = readers.next();
            try {
                if (!Set.of("jpeg", "png").contains(reader.getFormatName().toLowerCase(Locale.ROOT))) throw badImage();
                reader.setInput(stream, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if ((long) width * height > 25_000_000) throw QuoteProblem.invalid("Use a photo under 25 megapixels.");
                var options = reader.getDefaultReadParam();
                int sample = Math.max(1, Math.max(width, height) / 1800);
                options.setSourceSubsampling(sample, sample, 0, 0);
                BufferedImage input = reader.read(0, options);
                double scale = Math.min(1, 1800d / Math.max(input.getWidth(), input.getHeight()));
                var output = new BufferedImage(Math.max(1, (int) (scale * input.getWidth())),
                        Math.max(1, (int) (scale * input.getHeight())), BufferedImage.TYPE_INT_RGB);
                var graphics = output.createGraphics();
                try {
                    graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                    graphics.drawImage(input, 0, 0, output.getWidth(), output.getHeight(), Color.WHITE, null);
                } finally {
                    graphics.dispose();
                }
                var bytes = new ByteArrayOutputStream();
                ImageIO.write(output, "jpeg", bytes);
                return bytes.toByteArray();
            } finally {
                reader.dispose();
            }
        } catch (IOException ex) {
            throw badImage();
        }
    }

    private static QuoteProblem badImage() {
        return QuoteProblem.invalid("The photo could not be read. Choose a JPEG or PNG image.");
    }
}
