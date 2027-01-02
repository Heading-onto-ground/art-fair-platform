# ROB reviewer instructions

Not submitted. These steps are for Meta App Review of the read permission used by ROB (Role of Bridge).

The review site is https://meta-review.rob-roleofbridge.com. It is an unapproved preview. It is not the public service at https://rob-roleofbridge.com.

Do not put a password, token, or app secret in this file, in the repository, or in the screencast. The preview password and the ROB artist password belong only in Meta’s App Verification Details field. Do not send the Instagram password for @noas_no_art_special or @1wh13. Reviewers use their own Instagram professional account for the consent step.

## What the reviewer can test

ROB sign-in uses the app’s own artist account, not Facebook Login. Instagram is connected afterward, from the artist page, through Meta’s Facebook Login dialog. The requested access is the profile and posts of the Instagram account the artist selects. ROB does not request permission to publish, comment, or send messages.

The review artist is already connected to one Instagram professional account so imported posts, the private default, publish, hashtag search, the public profile, and withdrawal can be tested immediately. A reviewer who wants to repeat the consent step uses their own Instagram professional account. That account must be able to appear in the business-asset step while the app is in development. Do not disconnect the account that is already connected unless the later disconnect step is the one being tested, and do not disconnect it before the publish and search steps.

## Access

1. Open https://meta-review.rob-roleofbridge.com.
2. The page says “This preview is private” and “Unapproved test. This is not the public service at rob-roleofbridge.com.” Enter the preview password from App Verification Details. There is no Vercel login on this domain.
3. These pages do not need the preview password: https://meta-review.rob-roleofbridge.com/privacy, https://meta-review.rob-roleofbridge.com/terms, https://meta-review.rob-roleofbridge.com/data-deletion, and https://meta-review.rob-roleofbridge.com/data-deletion/status.
4. Open https://meta-review.rob-roleofbridge.com/en/login. Choose Artist. Sign in with the review artist email `review-artist@review.invalid` and the ROB password from App Verification Details. This account has no second factor.
5. Stay on English pages. The `/en/` prefix is English. The language control can also be set to EN.

## Instagram connection and imported posts

6. Open https://meta-review.rob-roleofbridge.com/en/artist/me. The Works area contains “Instagram connection”.
7. The connected username is shown there. Scheduled sync is off. Do not click “Sync now”. That button reads Instagram again. The posts already imported are enough to test the permission.
8. Imported posts are private. “Publish” is unchecked until the artist saves a choice. On the review site, a connected account shows “Reconnect Instagram with Facebook”. That button opens the same Facebook Login for Business dialog. It does not disconnect the account. Cancelling or failing the dialog leaves the saved connection, posts, and publication choices in place. A different Instagram account is refused. Do not click “Sync now” or “Disconnect”.
9. The dialog is Meta’s Facebook login, not an Instagram username login. The Facebook profile must be able to see the business asset that owns the connected professional account. Save only the profile and posts access. Do not grant publish, comment, or messaging. After consent, ROB returns to the artist page. Completing this step replaces the token on that same connection and reads one page of media. It is not required for testing posts that are already imported. A reviewer who wants to connect a different Instagram account needs a separate ROB artist that is not already connected.

## Publish, search, profile, and withdrawal

10. On one imported post, check “Publish” and click “Save selection”. Leave “Sync now” and “Disconnect” unclicked.
11. Open https://meta-review.rob-roleofbridge.com/en/search?q=%23art if the published caption contains `#art`. Open https://meta-review.rob-roleofbridge.com/en/search?q=%23photoshoot if it contains `#photoshoot`. The published post can appear there. Search reads ROB’s copy of posts from connected artists. It does not call Instagram hashtag search and it does not search accounts that are not connected.
12. Open https://meta-review.rob-roleofbridge.com/en/artist/public/review-artist. The review artist’s public profile is already enabled. Exhibition history is empty. The published post appears in the Instagram section. It can also appear on the English home page.
13. Return to Works. Uncheck “Publish” for that post and click “Save selection”. Reload search, the home page, and the public profile. The withdrawn post is no longer shown. It remains in the artist’s private import list.

## Disconnect and data deletion

14. “Disconnect” is on the same Instagram panel. It removes the access token, caption, hashtags, cached media addresses, and publication consent. The connection record and the post identifier can remain, and the post is not shown publicly. Do not click it until the publish and withdrawal steps are finished. Disconnecting the shared review connection removes that connection for the next reviewer until someone connects again.
15. Open https://meta-review.rob-roleofbridge.com/en/privacy and https://meta-review.rob-roleofbridge.com/en/data-deletion. Deleting Instagram data and deleting the ROB account are different requests. Both can be requested by email to contactnoaslab@gmail.com from the address on the ROB account. This page does not claim that the mailbox delivery was tested.
16. A signed Meta data-deletion callback is separate from disconnect. It deletes the Instagram data ROB stored from Meta, including the connection, username, token, posts, post ids, and permalinks. It does not delete the ROB account. The readable status page is https://meta-review.rob-roleofbridge.com/data-deletion/status?code=CONFIRMATION_CODE. That page does not show an Instagram user id.
17. The isolated review database keeps Neon change history for 6 hours (`history_retention_seconds` 21600). Do not restore the serving branch in place. That restore can return deleted Instagram rows and replaces every database on the branch, including the deletion record stored there. A second database on the same Neon endpoint is not independent. A deletion fingerprint can be kept only on a different Neon endpoint. That ledger is not configured on the review site. No point-in-time restore was executed, so this item is not complete. The production database is separate.

## What this access method does and does not satisfy

Meta’s rejection guide says a reviewer must be able to sign into the app and authorize an Instagram professional account, and that the screencast should show that authorization. The ROB test login and the preview password are the credentials that belong in App Verification Details. The reviewer is expected to authorize their own Instagram professional account. The passwords for @noas_no_art_special and @1wh13 are not reviewer credentials.

The already connected review artist lets a reviewer test import, the private default, publish, search, the public profile, and withdrawal without an Instagram password. A fresh consent recording was not included, because completing it again exchanges a token and reads one media page. Until that recording is approved and captured, the screencast does not by itself meet Meta’s published expectation that the video show the Facebook Login authorization.
