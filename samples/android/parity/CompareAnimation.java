package dev.pathshift.parity;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Locale;

/** Run the downloaded resource through Android's native software drawable renderer. */
public class CompareAnimation extends Instrumentation {
    private AnimatedVectorDrawable drawable;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    private Bitmap render() {
        Bitmap bitmap = Bitmap.createBitmap(240, 240, Bitmap.Config.ARGB_8888);
        drawable.draw(new Canvas(bitmap));
        return bitmap;
    }

    // Mean premultiplied channel error over the union of painted pixels.
    // Transparent margins cannot artificially improve the result.
    private double error(Bitmap nativeFrame, Bitmap preview) {
        long total = 0;
        int painted = 0;
        for (int y = 0; y < 240; y++) {
            for (int x = 0; x < 240; x++) {
                int a = nativeFrame.getPixel(x, y), b = preview.getPixel(x, y);
                int aa = Color.alpha(a), ba = Color.alpha(b);
                if (aa == 0 && ba == 0) continue;
                painted++;
                total += Math.abs(aa - ba);
                total += Math.abs(aa * Color.red(a) - ba * Color.red(b)) / 255;
                total += Math.abs(aa * Color.green(a) - ba * Color.green(b)) / 255;
                total += Math.abs(aa * Color.blue(a) - ba * Color.blue(b)) / 255;
            }
        }
        if (painted == 0) throw new AssertionError("Both frames are blank");
        return total / (painted * 4.0 * 255);
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            Context context = getTargetContext();
            int id = context.getResources().getIdentifier("signal_animated", "drawable", context.getPackageName());
            Bitmap[] frames = new Bitmap[3];
            float scale = ValueAnimator.getDurationScale();
            if (scale <= 0) throw new AssertionError("Enable animator duration scale on the test device");
            runOnMainSync(() -> {
                drawable = (AnimatedVectorDrawable) context.getDrawable(id);
                drawable.setBounds(0, 0, 240, 240);
                frames[0] = render();
                drawable.start();
                render(); // Select the software animation backend and start its clock.
            });
            long started = SystemClock.uptimeMillis();
            SystemClock.sleep(Math.round(500 * scale));
            runOnMainSync(() -> frames[1] = render());
            SystemClock.sleep(Math.max(0, started + Math.round(1000 * scale) + 100 - SystemClock.uptimeMillis()));
            runOnMainSync(() -> frames[2] = render());
            int[] times = {0, 500, 1000};
            boolean matches = true;
            for (int i = 0; i < times.length; i++) {
                String name = "native-" + times[i] + ".png";
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                frames[i].compress(Bitmap.CompressFormat.PNG, 100, out);
                result.putString("image-" + times[i], Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                try (InputStream in = context.getAssets().open("preview-" + times[i] + ".png")) {
                    double difference = error(frames[i], BitmapFactory.decodeStream(in));
                    result.putString(name, String.format(Locale.ROOT, "%.4f%% channel error", 100 * difference));
                    if (difference > 0.02) matches = false;
                }
            }
            if (!matches) throw new AssertionError("Native frames exceed the 2% comparison tolerance");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable e) {
            result.putString("failure", android.util.Log.getStackTraceString(e));
            finish(Activity.RESULT_CANCELED, result);
        }
    }
}
