# ROB — Meta App Review instructions for the integrated Instagram flow

Draft for the integrated release candidate. The current review site has not been updated to this release candidate. Complete the operator checklist below before submitting these instructions.

## Purpose and permission

ROB (Role of Bridge) lets artists build a public portfolio from Instagram professional accounts. Artists sign in to ROB with their ROB account and then connect Instagram through **Facebook Login for Business**.

The requested permission is **`instagram_basic`**: read the profile and posts of the Instagram professional account selected by the artist. ROB does not request permission to publish to Instagram, comment, or send messages. Public ROB pages display selected posts using official Instagram embeds.

- Review site: https://meta-review.rob-roleofbridge.com
- Privacy policy: https://meta-review.rob-roleofbridge.com/en/privacy
- Terms: https://meta-review.rob-roleofbridge.com/en/terms
- Data deletion instructions: https://meta-review.rob-roleofbridge.com/en/data-deletion
- Data deletion status: https://meta-review.rob-roleofbridge.com/en/data-deletion/status

## Operator checklist before submission

1. Confirm Business Verification and the current App Review status in the Meta App Dashboard for app `1687220559557613`. Confirm that the Facebook Login for Business configuration requests `instagram_basic`.
2. With explicit approval, update the review environment to this release candidate and apply `prisma/sql/add-instagram-sync.sql` to its database after taking a backup. Configure an independent deletion ledger.
3. Register the privacy policy, data deletion instructions, `/api/instagram/data-deletion`, and `/api/instagram/deauthorize` URLs in Meta.
4. Prepare separate ROB artist accounts:
   - an existing connected account, for viewing imported posts;
   - an unconnected account, for the initial connection;
   - a disposable account, for disconnecting and deleting data.
5. Add each account to `INSTAGRAM_TEST_LOGIN_EMAILS` and `INSTAGRAM_TEST_ARTIST_IDS`. While the Meta app is in development mode, give the reviewer's Facebook account the required app role and make sure it can access an Instagram professional account linked to a business asset.
6. Put all preview and ROB credentials only in Meta's **App Verification Details**. Include the public profile URL of each review artist. Do not put credentials in this document or in the recording.
7. Verify that each account can sign in. After the review, reset the disposable accounts before the next reviewer uses them.

## Reviewer steps

1. Open https://meta-review.rob-roleofbridge.com and enter the preview password from App Verification Details.
2. Open https://meta-review.rob-roleofbridge.com/en/login, choose **Artist**, and sign in with the unconnected ROB artist account supplied in App Verification Details.
3. Open https://meta-review.rob-roleofbridge.com/en/artist/me?tab=works. The `/en/` pages are in English.
4. In **Instagram connection**, click **Connect Instagram with Facebook**. Sign in to Facebook, select the business asset and Instagram professional account, and save the requested access. ROB returns to the English Works page and imports posts. All newly imported posts are private.
5. Leave the sync mode on **SELECTED_ONLY** and click **Sync now** once. Existing posts are updated without creating duplicates.
6. On one post, check **Publish** and **Include in Selected Works**. On another post, check only **Publish**. Leave a third post unchecked. Click **Save selection**.
7. Open https://meta-review.rob-roleofbridge.com/en/search and search for a hashtag in one of the published captions. Only published posts appear. Search covers posts that connected artists have published on ROB.
8. Open the public profile URL supplied for this artist. The post marked **Include in Selected Works** appears in **Selected Works** alongside any existing ROB works. The private post does not appear.
9. Return to Works, uncheck **Publish** for the first post, and click **Save selection**. Reload search and the public profile. The withdrawn post is no longer public.
10. Click **Reconnect Instagram with Facebook** and select the same Instagram account. The connection is renewed and existing publication choices remain. If authorization expires, ROB asks the artist to reconnect. A different Instagram account cannot replace an active connection until the current one is disconnected.
11. Sign out and sign in with the disposable ROB artist account. Connect a test Instagram account that is not connected to another ROB artist.
12. Publish a post, then click **Disconnect**. The post disappears from search and the public profile.
13. Reconnect the same account. Imported posts are private again.
14. Click **Delete Instagram data** and confirm. Open **View deletion status** to see the confirmation. The ROB account remains. The deleted Instagram account cannot be reconnected automatically; contact ROB support to restore access.
15. Artists can also request deletion by email at contactnoaslab@gmail.com, or remove ROB from their Meta account, which triggers the signed Meta callback.

## Errors

- If the artist cancels Facebook authorization, ROB returns to the Works page and shows an error. An existing connection remains unchanged.
- If a synchronization is already running, a second synchronization is rejected. Wait and try again.
- If the daily API limit is reached, ROB stops calling Instagram and asks the artist to try again later.
