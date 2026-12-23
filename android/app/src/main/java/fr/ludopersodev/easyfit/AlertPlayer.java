package fr.ludopersodev.easyfit;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.SoundPool;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import java.util.Locale;

/**
 * Bips, voix et vibrations. Tout passe par le canal « Alarme » d'Android : le son suit le volume
 * des alarmes, pas celui des médias, et s'entend même en mode silencieux.
 */
class AlertPlayer {

    private static final long SPEECH_DELAY_MS = 900;
    private static final long FIRST_REPEAT_MS = 4000;
    private static final long REPEAT_MS = 1500;
    private static final long RING_MAX_MS = 60_000;
    private static final long FOCUS_HOLD_MS = 5000;
    private static final long[] VIBRATION = { 0, 350, 150, 350 };

    private static final AudioAttributes ALARM = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable onRingEnd;
    private final AudioManager audio;
    private final Vibrator vibrator;
    private final SoundPool sounds;
    private final int beep;
    private TextToSpeech speech;

    // La baisse de la musique dure le temps de l'alerte
    private final AudioFocusRequest focus = new AudioFocusRequest.Builder(
        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
    )
        .setAudioAttributes(ALARM)
        .build();

    private boolean beepReady = false;
    private boolean beepWaiting = false;
    private boolean speechReady = false;
    private boolean ringing = false;
    private long ringEnd = 0;

    AlertPlayer(Context context, Runnable onRingEnd) {
        this.onRingEnd = onRingEnd;
        audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        sounds = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(ALARM).build();
        sounds.setOnLoadCompleteListener((pool, id, status) -> {
            beepReady = status == 0;
            if (beepReady && beepWaiting) playBeep();
        });
        beep = sounds.load(context, R.raw.alerte, 1);
        speech = new TextToSpeech(context, this::onSpeechInit);
    }

    private void onSpeechInit(int status) {
        // Rappel reçu sur le fil principal, une fois le constructeur terminé
        if (status != TextToSpeech.SUCCESS || speech == null) return;
        speech.setAudioAttributes(ALARM);
        speechReady = speech.setLanguage(Locale.FRANCE) >= TextToSpeech.LANG_AVAILABLE;
    }

    boolean isRinging() {
        return ringing;
    }

    void announce(String text) {
        silence();
        takeFocus();
        beepAndVibrate();
        speak(text);
        handler.postDelayed(this::abandonFocus, FOCUS_HOLD_MS);
    }

    void ring(String text) {
        silence();
        takeFocus();
        ringing = true;
        ringEnd = System.currentTimeMillis() + RING_MAX_MS;
        beepAndVibrate();
        speak(text);
        handler.postDelayed(repeat, FIRST_REPEAT_MS);
    }

    void silence() {
        ringing = false;
        beepWaiting = false;
        handler.removeCallbacksAndMessages(null);
        sounds.autoPause();
        vibrator.cancel();
        if (speechReady) speech.stop();
        abandonFocus();
    }

    void release() {
        silence();
        sounds.release();
        speech.shutdown();
    }

    private final Runnable repeat = new Runnable() {
        @Override
        public void run() {
            if (System.currentTimeMillis() >= ringEnd) {
                silence();
                onRingEnd.run();
                return;
            }
            beepAndVibrate();
            handler.postDelayed(this, REPEAT_MS);
        }
    };

    private void takeFocus() {
        audio.requestAudioFocus(focus);
    }

    private void abandonFocus() {
        audio.abandonAudioFocusRequest(focus);
    }

    private void beepAndVibrate() {
        if (beepReady) playBeep();
        else beepWaiting = true;
        vibrator.vibrate(VibrationEffect.createWaveform(VIBRATION, -1), ALARM);
    }

    private void playBeep() {
        beepWaiting = false;
        sounds.play(beep, 1f, 1f, 1, 0, 1f);
    }

    private void speak(String text) {
        if (text.isEmpty()) return;
        handler.postDelayed(
            () -> {
                if (speechReady) speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "alerte");
            },
            SPEECH_DELAY_MS
        );
    }
}
