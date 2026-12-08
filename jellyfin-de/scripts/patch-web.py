#!/usr/bin/env python3
"""Version-pinned playback/OSD seams. Does not modify the installed web client."""
import pathlib
import shutil
import subprocess
import sys

BASE = '0a580ce8df89282dfd120b6d5efb8e106da23bd5'
OWN = pathlib.Path(__file__).resolve().parents[1]
root = pathlib.Path(sys.argv[1]).resolve()
if subprocess.check_output(['git', '-C', str(root), 'rev-parse', 'HEAD'], text=True).strip() != BASE or subprocess.check_output(['git', '-C', str(root), 'status', '--porcelain'], text=True).strip():
    sys.exit('Expected a clean Jellyfin Web checkout at ' + BASE)
edits = {}
def replace(path, old, new):
    body = edits.get(path, (root / path).read_text())
    if body.count(old) != 1:
        sys.exit('Upstream seam mismatch: ' + path)
    edits[path] = body.replace(old, new)

manager = 'src/components/playback/playbackmanager.js'
replace(manager, "import merge from 'lodash-es/merge';", "import merge from 'lodash-es/merge';\nimport { deAudioSessions, dePlaybackQuery, dePlaybackResult, itemKey } from '../de/session-profile.js';")
replace(manager, '''    const itemId = item.Id;

    const query = {
        UserId: apiClient.getCurrentUserId(),''', '''    const itemId = item.Id;

    const deProfile = deAudioSessions.get(player, itemKey(item));
    let query = {
        UserId: apiClient.getCurrentUserId(),''')
replace(manager, '''    const res = await getMediaInfoApi(api).getPostedPlaybackInfo({ itemId: itemId, playbackInfoDto: query });
    return res.data;''', '''    query = dePlaybackQuery(query, deProfile);
    const res = await getMediaInfoApi(api).getPostedPlaybackInfo({ itemId: itemId, playbackInfoDto: query });
    return dePlaybackResult(res.data, deProfile, query.AudioStreamIndex);''')
replace(manager, '''        self.setAudioStreamIndex = function (index, player) {''', '''        self.getDEAudioProfile = function (player) {
            player = player || self._currentPlayer;
            return deAudioSessions.get(player, itemKey(self.currentItem(player)));
        };

        self.setDEAudioProfile = function (profile, player) {
            player = player || self._currentPlayer;
            const item = self.currentItem(player);
            if (!item || !enableLocalPlaylistManagement(player)) {
                return Promise.reject(new Error('DE audio is supported only by the local web player.'));
            }
            return deAudioSessions.apply(player, itemKey(item), profile, function () {
                return changeStream(player, getCurrentTicks(player), { DEAudioChange: true });
            });
        };

        self.setAudioStreamIndex = function (index, player) {''')

# Keep promise propagation scoped to changeStream and changeStreamToUrl.
body = edits[manager]
start = body.index('        function changeStream(player, ticks, params) {')
end = body.index('        function setSrcIntoPlayer(', start)
section = body[start:end]
for old, new in [
    ('            player.getDeviceProfile(currentItem, {', '            return player.getDeviceProfile(currentItem, {'),
    ('                getPlaybackInfo(player, apiClient, currentItem,', '                return getPlaybackInfo(player, apiClient, currentItem,'),
    ('                    if (validatePlaybackInfoResult(self, result)) {', '''                    if (self.currentItem(player) !== currentItem) {
                        throw new Error('Playback changed while applying the audio profile.');
                    }
                    if (validatePlaybackInfoResult(self, result)) {'''),
    ('                        streamInfo.resetSubtitleOffset = false;', '                        streamInfo.resetSubtitleOffset = false;\n                        streamInfo.deAudioChange = params.DEAudioChange === true;'),
    ('                            cancelPlayback();', "                            if (params.DEAudioChange) throw new Error('No enhanced playback URL was returned.');\n                            cancelPlayback();"),
    ('                        changeStreamToUrl(apiClient, player, playSessionId, streamInfo);', '                        return changeStreamToUrl(apiClient, player, playSessionId, streamInfo);'),
    ('                apiClient.stopActiveEncodings(playSessionId).then(function () {', '                return apiClient.stopActiveEncodings(playSessionId).then(function () {'),
    ('                    setSrcIntoPlayer(apiClient, player, streamInfo).then(afterSetSrc, afterSetSrc);', '''                    return setSrcIntoPlayer(apiClient, player, streamInfo).then(afterSetSrc, function (error) {
                        afterSetSrc();
                        if (streamInfo.deAudioChange) throw error;
                    });'''),
    ('                setSrcIntoPlayer(apiClient, player, streamInfo);', '                return setSrcIntoPlayer(apiClient, player, streamInfo);')
]:
    if section.count(old) != 1:
        sys.exit('Playback promise seam mismatch: ' + old)
    section = section.replace(old, new)
edits[manager] = body[:start] + section + body[end:]

replace(manager, '''                playerData.isChangingStream = false;

                onPlaybackError.call(player, e, {''', '''                playerData.isChangingStream = false;
                if (streamInfo.deAudioChange) throw e;

                onPlaybackError.call(player, e, {''')

controller = 'src/apps/legacy/controllers/playback/video/index.js'
replace(controller, "import escapeHtml from 'escape-html';", "import escapeHtml from 'escape-html';\nimport { showDEAudioDialog } from 'components/de/web/jellyfin-dialog.js';")
replace(controller, "    view.querySelector('.btnAudio').addEventListener('click', showAudioTrackSelection);", "    view.querySelector('.btnAudio').addEventListener('click', showAudioTrackSelection);\n    view.querySelector('.btnDEAudio').addEventListener('click', function () { showDEAudioDialog(playbackManager, currentPlayer, this); });")
replace('src/apps/legacy/controllers/playback/video/index.html',
        '                <div class="volumeButtons hide-mouse-idle-tv">',
        '''                <button is="paper-icon-button-light" class="btnDEAudio autoSize" title="DE Audio" aria-label="DE Audio">
                    <span class="xlargePaperIconButton" aria-hidden="true">DE</span>
                </button>
                <div class="volumeButtons hide-mouse-idle-tv">''')
for path, body in edits.items():
    (root / path).write_text(body)
dest = root / 'src/components/de'
dest.mkdir(exist_ok=True)
for name in ['audio-profile.mjs', 'session-profile.mjs']:
    # Jellyfin's source Babel rule matches .js, not .mjs. Feed owned modules
    # through its normal transpilation path for older webOS browser engines.
    (dest / name.replace('.mjs', '.js')).write_text((OWN / name).read_text().replace('.mjs', '.js'))
(dest / 'web').mkdir(exist_ok=True)
for name in ['de-menu.mjs', 'de-menu.css', 'jellyfin-dialog.mjs', 'jellyfin-dialog.css']:
    (dest / 'web' / name.replace('.mjs', '.js')).write_text((OWN / 'web' / name).read_text().replace('.mjs', '.js'))
print('Applied DE playback and OSD seams to ' + BASE)
