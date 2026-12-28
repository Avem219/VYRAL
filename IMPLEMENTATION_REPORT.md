# VYRAL implementation report

This is a voice-note update, NOT the complete 14-phase upgrade requested.

## Changed
- Fixed: WebM/MP4 voice recordings were detected as video and rejected on upload.
- Recorder: tap to record, timer, 5-minute limit, cancel, preview, send, retry after failed send, permission errors.
- Player: play/pause, seek, duration, waveform decoded from the real audio.
- Server rejects attachments whose media type does not match the message type.
- Added src/lib/__tests__/voice-note.test.ts.

## Verified
- TypeScript: passed. ESLint: 0 errors, 29 warnings. Tests: 38/38 on PostgreSQL. Production build: passed.
- Not tested: real microphone recording or playback on a device or browser.

## Not implemented or audited in this pass
Visual redesign, Universe, root loading, feed and stories, the rest of messaging (groups, reactions, forwarding, search, lists, upload progress), content management, profiles, followers, settings and privacy, security features, related database work and their new tests.
Some of these may already exist in part; they were not reviewed.

## Second update: feed (supersedes the feed entry above)
- Liked and saved state now survives reloads; like counts no longer double-count.
- Infinite scroll, 12 posts per page, over the newest 500 posts. Following is chronological.
- Refresh, error and retry states. The post menu now works: follow/unfollow, report, share.
- Reacting to a post you cannot view is now rejected.
- Verified: typecheck, build, 40/40 tests, ESLint 0 errors, and an API run (pagination, like state). The screen itself was not tested in a browser.
- Feed still missing: repost, post edit/delete, pinning, comment reactions. Stories were not reviewed.

## Third update: post management
- Owners can edit text, change visibility and delete posts from the feed menu; others get "Not found".
- Blocked users can no longer follow each other.
- Feed still missing: repost, pinning, drafts, comment reactions.

## Outstanding from the original request
Repost, pin, drafts; stories review; groups, lists, reactions, forwarding and search in messaging; Universe; root loading; visual redesign; profiles and followers; settings and privacy; account security (2FA, sessions, deletion). Areas not reviewed may partly exist.

## Fourth update: profiles
- Followers/following lists with search, follow/unfollow and remove follower.
- Friends state, mutual followers, likes count, share, report, block and unblock.
- Posts and Liked tabs (Liked is owner-only), 12 thumbnails at a time.
- Verified: typecheck, build, 40/40 tests, ESLint 0 errors, API checks for block and Liked privacy. Screens not tested in a browser.
- Profile still missing: private accounts and follow requests, reposts tab, pinned labels, view counts, verification badge, new header layout, and the edit-profile rules (30-day username limit, 80-character bio, camera capture, link validation).

## Fifth update: private accounts
- Private account switch, follow requests (request, cancel, accept, decline). Going public approves pending requests. Existing followers stay.
- Private content is limited to followers in feed, profile, post/reel pages, stories, reels, search, trending, public feed, sitemap and media.
- Database migration 0003 (profiles.is_private, follow_requests). Run it before deploying; see the guide.
- Verified: typecheck, build, 40/40 tests; live checks of a post for stranger, pending and approved viewers. Stories, reels and media privacy were not tested live. No new automated privacy tests. No request notifications yet.

## Sixth update: messaging
- Blocked users can no longer message each other in existing direct chats; replies must belong to the same chat.
- Reply, reactions, copy, Sent/Read status, search of loaded messages, profile link for report/block.
- Messages sent within the same second keep their order.
- Verified: typecheck, build, 40/40 tests, live API checks. Screen not tested in a browser.
- Messaging still missing: forwarding, delete for yourself, pinning, delivery receipts, group management screens, shared lists, upload progress, conversation search.

## Seventh update: account security (Settings)
- Change password (signs out other devices), list and remove sessions, delete account with a 30-day grace period cancelled by signing in.
- Expired accounts are purged hourly by server.ts. Uploaded media files are not removed from storage.
- During the grace period the account remains visible. Google-only accounts cannot yet set a password or delete themselves here.
- Database migration 0004 (users.deletion_requested_at).
- Verified: typecheck, build, 41/41 tests, live API checks. Settings screen not tested in a browser.
- Still missing: 2FA, backup codes, passkeys, security alerts, login history, email/phone verification.
