# ROB Meta review package

Prepared 3 December 2026 from the V6 implementation. Not submitted. Public URLs below are the paths to deploy after a separate approval. They are not live from this branch.

## English service description

ROB (Role of Bridge) is an artist discovery and opportunity platform.

Artists can connect their own Instagram professional accounts to import and select artworks they wish to showcase on their ROB profiles.

The purpose of this integration is to reduce repetitive portfolio uploads and help artists become discoverable by galleries, curators, and other artists.

ROB only accesses Instagram accounts authorized by registered users. Artists retain control over which posts are displayed and may disconnect their accounts or request deletion of their imported data.

ROB does not collect Instagram posts from non-member artists without authorization, sell Instagram user data, or publish content to Instagram on behalf of users.

The requested permissions are limited to the read access necessary to provide this experience.

## Permission rationale

Request only the read permission used by the selected login product.

- Instagram Login path: `instagram_business_basic`
- Current Unified Login configuration described in the V6 notes: `instagram_basic`

Do not request publish, comment, or messaging permissions. Do not describe `instagram_basic` and `instagram_business_basic` as the same permission.

Official public embeds use tokenless Instagram oEmbed and do not require this review. Account connection and automatic import do.

## Reviewer access

- Privacy: `/privacy`
- Terms: `/terms`
- Data deletion instructions: `/data-deletion`
- Deauthorize callback: `POST /api/instagram/deauthorize`
- Data deletion callback: `POST /api/instagram/data-deletion`
- Deletion status page, readable without login: `/data-deletion/status?code=CONFIRMATION_CODE`
- Machine status, not the page Meta users should open: `GET /api/instagram/data-deletion/status?code=CONFIRMATION_CODE`
- Signed-in embed preview, not a public feed: `/artist/instagram-embed`

The reviewer needs a ROB artist test account. The Instagram test user must be a professional account with a role on the app until Advanced Access and Live mode are approved. Do not send a password or token in this document.

## Screen recording

1. Open ROB and sign in as the artist test account.
2. Show the empty Instagram connection state.
3. Start the connection and stop on Meta’s consent screen, showing only the read permission.
4. Return to ROB and show imported posts still marked private.
5. Select one post and show that the artist, not ROB, made the choice.
6. Withdraw the selection.
7. Disconnect and show that the token and caption are cleared.
8. Open `/data-deletion` and show the email request and the Meta callback status URL.

## Stored permalinks, read 3 December 2026

The isolated Neon database still has 26 InstagramMedia rows. These four selected ids have permalinks, and one additional carousel from the same collection does too.

- 18651277378003801 IMAGE https://www.instagram.com/p/Dge8dMcB-Vt/
- 18072524240708468 VIDEO https://www.instagram.com/reel/DcDjpvFpPs4/
- 18256082602307146 VIDEO https://www.instagram.com/reel/DbQbvHnpD-d/
- 18109032142855610 VIDEO https://www.instagram.com/reel/DXWuPkzCerp/
- 18085706705150820 CAROUSEL_ALBUM https://www.instagram.com/p/DaE1X_3mUbH/

Official embed pages for the image, three videos, the carousel, and a phone-width image were rendered in a browser. Instagram profile, logo, and actions stayed visible. A nonexistent post shows Instagram’s removed-post message. No Graph media call was made for this check.

## Login to keep

The connection that succeeded used Unified Login, app `1687220559557613`, configuration `2119662462009406`, permission `instagram_basic`. The current OAuth code requests `instagram_business_basic`. Neither implementation was deleted. The dashboard has to show which product is the one reviewers will use before a permission is submitted.

## What is not ready to submit

- The pages are in this branch, not on https://rob-roleofbridge.com.
- Business Verification and Advanced Access are not visible from the repository.
- The dashboard mode, Live or Development, was not opened in this preparation.
- The four previously selected 1wh13 posts were not embedded because their permalinks are not stored in this repository. A tokenless call was made only for Meta’s documented sample post.
- Scheduled sync stays off.

## After the 4 December 2026 caption read

Not submitted. No further Graph call was made for this update.

One approved media read updated the isolated test database. The newest 1wh13 caption was `#art#photoshoot`. Search on that database returned the same post for `#art`, `#photoshoot`, `#ART`, and `#PHOTOSHOOT`. Twenty-two rows without public consent stayed out. Production `https://rob-roleofbridge.com` still serves the old four-post catalog and was not changed.

ROB does not call Instagram’s hashtag search endpoint. It reads media the connected member already authorized, stores the caption, and extracts tags locally.

Two approvals have to stay separate:

- Connecting an account: the member grants read access and ROB imports that member’s own posts.
- Public search: only posts that member explicitly publishes can appear to other people. This is not permission to collect or search non-members.

Scheduled sync is one media page per connected artist per hour, with no extra token-debug call. It is implemented and left off until Meta’s rate limits and this use are accepted. Ten artists at that interval are about 240 media reads a day.

## What the reviewer video should show

1. Sign in as the ROB artist test account.
2. Show the empty connection, then Meta’s consent screen with only the read permission.
3. Return to ROB and show imported posts still private.
4. Publish one post by the artist’s own choice, then withdraw it.
5. Edit a caption on Instagram, sync once, and show the new tag in ROB search.
6. Disconnect and show the token and caption cleared.
7. Open `/privacy`, `/terms`, and `/data-deletion`.

Do not record a production account password or an access token.

## Who does what

The repository can prepare the description, the callback URLs, the legal drafts, and the recording order. It cannot see the Meta dashboard.

Someone with dashboard access still has to report the app mode, Business Verification, and whether the granted permission is `instagram_basic` or `instagram_business_basic`. The app id `1687220559557613` and configuration `2119662462009406` stay as they are. Do not create a second app.

Submission, Live mode, and Advanced Access stay unapproved until that report and a separate go-ahead.

## OAuth recorded in this code

The live 1wh13 connection used Unified Login. The authorize URL is `https://www.facebook.com` dialog with `config_id` and no extra publish, comment, or messaging scope. The Instagram Login code path, used only when no configuration id is set, requests `instagram_business_basic`.

The December review note names app `1687220559557613`, configuration `2119662462009406`, and permission `instagram_basic` for that Unified Login setup. The dashboard is still the source for which of those two permission names is granted. This repository cannot see Business Verification, app mode, or Advanced Access.

Public search and caption indexing are a separate use from connecting an account. Both stay behind `DISCOVER_INSTAGRAM_PUBLIC_FEED` and `META_USE_CASE_APPROVED`. Scheduled sync stays behind `INSTAGRAM_AUTO_SYNC`. None of the three is on in this candidate.

## Review text for instagram_basic, 5 December 2026

Not submitted. Business verification and the permission review are unchanged.

ROB (Role of Bridge) lets a registered artist connect their own Instagram account and import that account’s posts. ROB reads only accounts a member connects. It does not collect posts from accounts that have not been connected, and it does not request permission to publish, comment, or send messages.

The artist chooses which imported posts ROB may show. Posts stay private until that choice. The artist can withdraw a post or disconnect the account.

ROB stores captions and hashtags from those connected posts so the member’s own work can be found in ROB search. This is not Instagram’s public hashtag search, and it is not a search of non-members. Public display on the home, search, and profile stays off until Meta approves that use.

The operator on the legal pages is the sole proprietorship 노아스(noartspecial), registration 412-07-64531. A reviewer account is not provisioned in this repository. Do not send the 1wh13 production connection or a password.

## Recording order

1. Sign in to ROB with a reviewer artist account that is also an Instagram professional tester on app 1687220559557613.
2. Show the empty connection, then Meta’s consent screen with only the read permission.
3. Return to ROB and show the imported posts still private.
4. Publish one post by the artist’s choice.
5. Show that post’s caption and hashtag in ROB search. Say on screen that the search covers connected members only.
6. Withdraw that post, then disconnect. Show the token and caption cleared, and say that the connection record and post identifier can remain until a data-deletion request.
7. Open https://rob-roleofbridge.com/privacy, /terms, and /data-deletion after those pages are deployed. Show the email deletion request and the difference between disconnect and Meta data deletion.

## Dashboard values to enter after the legal deploy is approved

- App icon: upload `docs/meta/rob-app-icon-1024.png` from this machine. Do not change the website or the PWA icon.
- Privacy policy URL: `https://rob-roleofbridge.com/privacy`
- Terms URL, if the form asks: `https://rob-roleofbridge.com/terms`
- Data deletion instructions URL: `https://rob-roleofbridge.com/data-deletion`
- Leave the existing test data-deletion callback in place. Do not switch it to the production callback in this release.
- Category remains a dashboard choice. This repository does not select it.

## Callback compliance

Meta’s data-deletion callback must start deletion of data the app received from Meta, and the status link must explain the request in human-readable form. A disconnect that keeps the Instagram user id, username, permalink, and post id is not that deletion. The callback in this candidate deletes those Meta-sourced rows and marks the request complete only after the delete succeeds. The completed record keeps the confirmation code, status, and times, and clears the Instagram user id. The readable page is /data-deletion/status?code=CONFIRMATION_CODE. That callback is not part of the legal-page deploy, and the production callback is not switched.
