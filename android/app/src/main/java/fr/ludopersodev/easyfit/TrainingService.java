package fr.ludopersodev.easyfit;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Logger;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Garde la séance vivante écran éteint : position GPS, fin des minuteurs et alertes.
 * Toutes les méthodes s'appellent sur le fil principal.
 */
public class TrainingService extends Service {

    public interface Listener {
        void onDeadline();
        void onAlarmStopped();
        void onLocation(Location location);
        void onGpsEnabled(boolean enabled);
    }

    static final String EXTRA_GPS = "gps";
    private static final String ACTION_STOP_ALARM = "fr.ludopersodev.easyfit.STOP_ALARM";

    private static final String CHANNEL_SESSION = "session";
    private static final String CHANNEL_ALERTS = "alerts";
    private static final int NOTIFICATION_SESSION = 1;
    private static final int NOTIFICATION_ALERT = 2;

    private static final long GPS_INTERVAL_MS = 1000;
    /** Délai laissé à la page pour annoncer la suite avant que le service ne le fasse lui-même. */
    private static final long FALLBACK_DELAY_MS = 1500;
    private static final long WAKE_LOCK_MAX_MS = 6 * 60 * 60 * 1000L;

    /** Laisse le temps à la page de lancer l'étape suivante avant que le téléphone ne s'endorme. */
    private static final long WAKE_LOCK_GRACE_MS = 10_000;

    private static TrainingService instance;
    private static Listener listener;
    private static final List<Consumer<String>> startCallbacks = new ArrayList<>();

    private final Handler handler = new Handler(Looper.getMainLooper());
    private AlertPlayer player;
    private PowerManager.WakeLock wakeLock;
    private LocationManager locationManager;

    private boolean gpsActive = false;
    private String timerTitle = null;
    private long timerBase = 0;
    private boolean timerCountsDown = false;
    private String fallbackText = "";

    static TrainingService getInstance() {
        return instance;
    }

    static boolean isRunning() {
        return instance != null;
    }

    static void setListener(Listener value) {
        listener = value;
    }

    /** @return false si un autre écran écoute déjà à sa place */
    static boolean removeListener(Listener value) {
        if (listener != value) return false;
        listener = null;
        return true;
    }

    /** Le rappel reçoit null si le service a démarré, sinon le message d'erreur. */
    static void whenStarted(Consumer<String> callback) {
        startCallbacks.add(callback);
    }

    static void startFailed(String error) {
        finishStart(error);
    }

    private static void finishStart(String error) {
        List<Consumer<String>> callbacks = new ArrayList<>(startCallbacks);
        startCallbacks.clear();
        for (Consumer<String> callback : callbacks) callback.accept(error);
    }

    // ------------------------------------------------------------------ Cycle de vie

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "easyfit:session");
        wakeLock.setReferenceCounted(false);
        player = new AlertPlayer(this, this::updateWakeLock);
        createChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_ALARM.equals(intent.getAction())) {
            silence();
            if (listener != null) listener.onAlarmStopped();
            return START_NOT_STICKY;
        }

        boolean gps = intent != null && intent.getBooleanExtra(EXTRA_GPS, false);
        try {
            int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            if (gps || gpsActive) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
            ServiceCompat.startForeground(this, NOTIFICATION_SESSION, sessionNotification(), type);
            instance = this;
            if (gps) startGps();
            finishStart(null);
        } catch (RuntimeException e) {
            Logger.error("Démarrage du suivi de séance impossible", e);
            finishStart(String.valueOf(e.getMessage()));
            if (instance == null) stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        handler.removeCallbacksAndMessages(null);
        stopGps();
        player.release();
        notifications().cancel(NOTIFICATION_ALERT);
        if (wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** Le processeur ne reste éveillé que si un minuteur, le GPS ou une alarme en a besoin. */
    private void updateWakeLock() {
        boolean needed = timerTitle != null || gpsActive || player.isRinging();
        if (needed) wakeLock.acquire(WAKE_LOCK_MAX_MS);
        else if (wakeLock.isHeld()) wakeLock.acquire(WAKE_LOCK_GRACE_MS);
    }

    // ------------------------------------------------------------------ GPS

    private final LocationListener locationListener = new LocationListener() {
        @Override
        public void onLocationChanged(@NonNull Location location) {
            if (listener != null) listener.onLocation(location);
        }

        @Override
        public void onProviderEnabled(@NonNull String provider) {
            if (listener != null) listener.onGpsEnabled(true);
        }

        @Override
        public void onProviderDisabled(@NonNull String provider) {
            if (listener != null) listener.onGpsEnabled(false);
        }

        // Appelée par Android 8 à 10 : sans elle, l'app y plante.
        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {}
    };

    private void startGps() {
        if (gpsActive) return;
        if (
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) !=
            PackageManager.PERMISSION_GRANTED
        ) return;
        locationManager.requestLocationUpdates(
            LocationManager.GPS_PROVIDER,
            GPS_INTERVAL_MS,
            0f,
            locationListener,
            Looper.getMainLooper()
        );
        gpsActive = true;
        updateWakeLock();
    }

    void stopGps() {
        if (!gpsActive) return;
        locationManager.removeUpdates(locationListener);
        gpsActive = false;
        updateWakeLock();
    }

    // ------------------------------------------------------------------ Minuteurs

    void countDown(String title, long until, String fallback) {
        setTimer(title, until, true);
        fallbackText = fallback;
        handler.postDelayed(deadline, Math.max(0, until - System.currentTimeMillis()));
    }

    void countUp(String title, long since) {
        setTimer(title, since, false);
    }

    void clearTimer() {
        setTimer(null, 0, false);
    }

    private void setTimer(String title, long base, boolean countsDown) {
        cancelDeadline();
        timerTitle = title;
        timerBase = base;
        timerCountsDown = countsDown;
        updateWakeLock();
        notifications().notify(NOTIFICATION_SESSION, sessionNotification());
    }

    private void cancelDeadline() {
        handler.removeCallbacks(deadline);
        handler.removeCallbacks(fallback);
    }

    private final Runnable fallback = () -> {
        clearTimer();
        announce(fallbackText);
    };

    private final Runnable deadline = new Runnable() {
        @Override
        public void run() {
            // L'horloge a pu être recalée pendant l'attente
            long left = timerBase - System.currentTimeMillis();
            if (left > 0) {
                handler.postDelayed(this, left);
                return;
            }
            handler.postDelayed(fallback, FALLBACK_DELAY_MS);
            if (listener != null) listener.onDeadline();
        }
    };

    // ------------------------------------------------------------------ Alertes

    void announce(String text) {
        handler.removeCallbacks(fallback);
        player.announce(text);
    }

    void ring(String text) {
        handler.removeCallbacks(fallback);
        player.ring(text);
        updateWakeLock();
        notifications().notify(NOTIFICATION_ALERT, alertNotification(text));
    }

    void silence() {
        player.silence();
        updateWakeLock();
        notifications().cancel(NOTIFICATION_ALERT);
    }

    // ------------------------------------------------------------------ Notifications

    private NotificationManager notifications() {
        return (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private void createChannels() {
        NotificationChannel session = new NotificationChannel(
            CHANNEL_SESSION,
            getString(R.string.channel_session),
            NotificationManager.IMPORTANCE_LOW
        );
        // Le son et la vibration viennent d'AlertPlayer, au volume des alarmes
        NotificationChannel alerts = new NotificationChannel(
            CHANNEL_ALERTS,
            getString(R.string.channel_alerts),
            NotificationManager.IMPORTANCE_HIGH
        );
        alerts.setSound(null, null);
        alerts.enableVibration(false);
        alerts.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        notifications().createNotificationChannel(session);
        notifications().createNotificationChannel(alerts);
    }

    private PendingIntent openApp() {
        Intent intent = new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private NotificationCompat.Builder builder(String channel) {
        return new NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(this, R.color.brand))
            .setContentIntent(openApp())
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
    }

    private Notification sessionNotification() {
        NotificationCompat.Builder builder = builder(CHANNEL_SESSION)
            .setContentTitle(timerTitle != null ? timerTitle : getString(R.string.session_running))
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        if (timerTitle != null) {
            builder.setWhen(timerBase).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(timerCountsDown);
        } else {
            builder.setShowWhen(false);
        }
        return builder.build();
    }

    private Notification alertNotification(String text) {
        PendingIntent stop = PendingIntent.getService(
            this,
            0,
            new Intent(this, TrainingService.class).setAction(ACTION_STOP_ALARM),
            PendingIntent.FLAG_IMMUTABLE
        );
        return builder(CHANNEL_ALERTS)
            .setContentTitle(text)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setDeleteIntent(stop)
            .addAction(0, getString(R.string.stop_alarm), stop)
            .build();
    }
}
