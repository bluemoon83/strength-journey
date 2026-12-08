# Strength Journey on Home Assistant OS

Strength Journey runs inside Home Assistant and stores workouts and body measurements in its own SQLite database in the app data directory. Open it through Home Assistant Ingress using an administrator account. The app does not publish a port on your network.

## Install

1. Commit and push these files to the repository's default branch. If installing from a test branch, append `#branch-name` to the repository URL.
2. In Home Assistant, open **Settings → Apps → Install app** (called **Add-ons → Add-on Store** on older versions). In the store menu, open **Repositories** and add `https://github.com/bluemoon83/strength-journey`.
3. Select **Strength Journey**, install it, then start it. Enable **Show in sidebar**, or use **Open Web UI**. Home Assistant builds the image on the server. The first install needs internet access to download the base image and npm dependencies.

## Move your history

1. In the Supabase version of Strength Journey, check that history has finished loading and looks right. Resume the Supabase project first if needed.
2. Go to **Settings → Full backup** and save the JSON somewhere private.
3. In the Home Assistant version, select **Settings → Choose backup file** and confirm the restore preview. Compare workout and body update counts with the original. Check the next workout in the rotation.
4. Open Home Assistant on your phone over mobile data and check that Strength Journey loads. Save a workout there, then reload and check that the workout appears in History. Use the Home Assistant version for future sessions once the checks pass.

Keep the original JSON and cloud history until migration is verified. The two versions store their data separately. Include Strength Journey in your Home Assistant backups and periodically save a full JSON export. Once you have switched, you can disable the Supabase keep-alive workflow in GitHub Actions.
