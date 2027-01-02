# ROB Meta operator guide

Prepared 4 December 2026. Not submitted. The app already in use stays as it is. Do not create a second app.

The live 1wh13 connection used Unified Login. In this repository that is the Facebook dialog with a configuration id. The recorded identifiers are app `1687220559557613` and configuration `2119662462009406`. The dashboard, not this file, shows whether the granted read permission is `instagram_basic` or `instagram_business_basic`.

Two approvals are separate:

- Account connection: a registered ROB artist grants read access, and ROB imports that artist’s own posts.
- Public feed and search: only posts that artist explicitly publishes can appear on the home, search, and public profile. This is not permission to collect non-members, and it is not permission to publish to Instagram.

Scheduled sync is one media read per connected artist per hour. It stays off until Meta’s limits and this use are accepted.

## What to open

Sign in at https://developers.facebook.com/apps/ and open the existing ROB app. Capture these screens. Do not include an access token, app secret, or password in the capture.

1. App home. The top of the page shows Development or Live.
2. App settings, then Basic. Confirm the app id, the privacy policy URL, the terms URL, and the data deletion URL. Those paths are `/privacy`, `/terms`, and `/data-deletion` on the public site after release. They are not live from this branch yet.
3. The Instagram or Facebook Login for Business product that holds configuration `2119662462009406`. The permission list on that configuration is the account-connection permission.
4. App Review, then Permissions and Features. This is where Advanced Access is requested. Read access for the artist’s own media belongs here. Publish, comment, and messaging permissions should not be added.
5. Business verification. In Business settings, open Business info or Security Center and read the verification status. A company and a sole person follow different forms. Leave this unset in the legal pages until the operator is chosen.

## Recording order for review

1. Sign in to ROB as the artist test account.
2. Show the empty connection, then Meta’s consent screen with only the read permission.
3. Return to ROB and show imported posts still private.
4. Publish one post by the artist’s choice, then withdraw it.
5. Show a caption change appearing in search. The 4 December isolated test already did this for `#art` and `#photoshoot`. Do not spend another Graph call only to repeat it.
6. Disconnect and show the token and caption cleared.
7. Open the privacy, terms, and data-deletion pages.

## Operator

The registered trade name is 노아스(noartspecial), a sole proprietorship and a simplified taxpayer. It is not a corporation. The legal pages use that certificate name. The Meta business submission used 노아스(no art special). This preparation does not change that submission.

Business registration number: 412-07-64531. Representative: 홍양화. Place of business: 서울특별시 광진구 용마산로2길 8-10, B2호(중곡동). Opened: 5 November 2024.

## Callbacks, after a separate production deploy

Do not point Meta at a preview URL. Preview access returns 401 before the route runs. Do not point Meta at localhost.

When https://rob-roleofbridge.com is serving this branch and the public Instagram flags are still off, the dashboard fields are:

- Privacy policy URL: `https://rob-roleofbridge.com/privacy`
- Data deletion instructions: `https://rob-roleofbridge.com/data-deletion`
- Deauthorize callback: `https://rob-roleofbridge.com/api/instagram/deauthorize`
- Data deletion callback: `https://rob-roleofbridge.com/api/instagram/data-deletion`

Leave the callback fields as they are until those production paths respond. A missing signed request returns 400. That check does not delete data. A signed request against production is a real disconnect and needs a separate approval.

The app icon file for upload is `docs/meta/rob-app-icon-1024.png`. Uploading it, choosing the category, and submitting review stay in the dashboard.

## Still blocked on a person

- App mode, Business Verification, and the granted permission name, from the screens above.
- The current test callback URL stays in the dashboard. Do not replace it with the production callback in this legal release.
- Inbox tests for `contact@rob-roleofbridge.com` and `contactnoaslab@gmail.com` were not completed. DNS shows Cloudflare MX for the domain and Gmail MX for gmail.com. That does not prove a person can receive and reply.
- The certificate name and the Meta business name differ by a space. Do not edit the Meta submission from this repository.
