package fr.ludopersodev.easyfit;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Pont entre l'écran de séance (src/lib/nativeSession.js) et TrainingService. */
@CapacitorPlugin(
    name = "TrainingSession",
    permissions = {
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }
        ),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class TrainingSessionPlugin extends Plugin implements TrainingService.Listener {

    @Override
    public void load() {
        TrainingService.setListener(this);
    }

    @Override
    protected void handleOnDestroy() {
        // Un nouvel écran a pu prendre le relais avant la fin de celui-ci
        if (TrainingService.removeListener(this)) stopService();
    }

    /** À appeler quand l'app est visible : Android interdit de démarrer ce service en arrière-plan. */
    @PluginMethod
    public void start(PluginCall call) {
        boolean canAsk = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU;
        PermissionState state = canAsk ? getPermissionState("notifications") : PermissionState.GRANTED;
        if (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
        } else {
            startService(call, false);
        }
    }

    // Sans notifications, les sons et le GPS fonctionnent quand même : on continue dans tous les cas.
    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        startService(call, false);
    }

    @PluginMethod
    public void startGps(PluginCall call) {
        if (hasPreciseLocation()) startService(call, true);
        else requestPermissionForAlias("location", call, "locationAnswered");
    }

    @PermissionCallback
    private void locationAnswered(PluginCall call) {
        if (hasPreciseLocation()) startService(call, true);
        else call.resolve(new JSObject().put("granted", false));
    }

    @PluginMethod
    public void stopGps(PluginCall call) {
        withService(call, TrainingService::stopGps);
    }

    @PluginMethod
    public void setTimer(PluginCall call) {
        String title = call.getString("title", "");
        String fallback = call.getString("fallback", "");
        Double until = call.getDouble("until");
        Double since = call.getDouble("since");
        withService(call, (service) -> {
            if (until != null) service.countDown(title, until.longValue(), fallback);
            else service.countUp(title, since == null ? System.currentTimeMillis() : since.longValue());
        });
    }

    @PluginMethod
    public void clearTimer(PluginCall call) {
        withService(call, TrainingService::clearTimer);
    }

    @PluginMethod
    public void announce(PluginCall call) {
        String text = call.getString("text", "");
        withService(call, (service) -> service.announce(text));
    }

    @PluginMethod
    public void ring(PluginCall call) {
        String text = call.getString("text", "");
        withService(call, (service) -> service.ring(text));
    }

    @PluginMethod
    public void silence(PluginCall call) {
        withService(call, TrainingService::silence);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopService();
        call.resolve();
    }

    @Override
    public void onDeadline() {
        notifyListeners("deadline", new JSObject());
    }

    @Override
    public void onAlarmStopped() {
        notifyListeners("alarmStopped", new JSObject());
    }

    @Override
    public void onLocation(Location location) {
        JSObject data = new JSObject();
        data.put("latitude", location.getLatitude());
        data.put("longitude", location.getLongitude());
        data.put("accuracy", location.getAccuracy());
        if (location.hasSpeed()) data.put("speed", location.getSpeed());
        data.put("timestamp", location.getTime());
        notifyListeners("position", data);
    }

    @Override
    public void onGpsEnabled(boolean enabled) {
        notifyListeners("gpsEnabled", new JSObject().put("enabled", enabled));
    }

    private interface ServiceAction {
        void run(TrainingService service);
    }

    private void withService(PluginCall call, ServiceAction action) {
        getActivity().runOnUiThread(() -> {
            TrainingService service = TrainingService.getInstance();
            if (service != null) action.run(service);
            call.resolve();
        });
    }

    private boolean hasPreciseLocation() {
        return (
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    private void startService(PluginCall call, boolean gps) {
        Context context = getContext();
        getActivity().runOnUiThread(() -> {
            TrainingService.whenStarted((error) -> {
                if (error == null) call.resolve(new JSObject().put("granted", true));
                else call.reject(error);
            });
            try {
                ContextCompat.startForegroundService(
                    context,
                    new Intent(context, TrainingService.class).putExtra(TrainingService.EXTRA_GPS, gps)
                );
            } catch (RuntimeException e) {
                // ForegroundServiceStartNotAllowedException : l'app n'est plus visible
                TrainingService.startFailed(String.valueOf(e.getMessage()));
            }
        });
    }

    private void stopService() {
        getContext().stopService(new Intent(getContext(), TrainingService.class));
    }
}
