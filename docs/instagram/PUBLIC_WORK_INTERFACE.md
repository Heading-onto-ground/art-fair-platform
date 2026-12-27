# Public work interface for a future ROB agent

This describes works an artist has already chosen to show. It is not an agent implementation.

An agent may read only the public fields below. It must not receive an Instagram access token, a token cipher, an OAuth code, an OAuth state, an app secret, or a post the artist has not published.

## Two records

| Record | Table | When it is public |
| --- | --- | --- |
| ROB work | `Artwork` | `isPublic` and `inPortfolio` are both true. Selected Works uses this pair. Creative Series is built from public works. |
| Instagram post | `InstagramMedia` | Connection `status` is `ACTIVE`, media `status` is `PUBLISHED`, `moderation` is `OK`, `consentedAt` and `publishReason` are set. |

`Artwork.inPortfolio` chooses Selected Works. `Artwork.isPublic` is a separate switch. A public work that is not in the portfolio can still illustrate a series.

## Fields an agent may read for a published work

- Source: `rob` or `instagram`
- Artist public id and display name
- Work id
- Title, when the artist saved one
- Caption or description the artist left on the public record
- Series id and series name, when the work is linked to a series
- Portfolio order
- Public page URL
- For an Instagram post, the permalink on instagram.com and the hashtags stored on the published row
- Whether the artist marked it as a portfolio reference (`promotionKind` = `INSTAGRAM_REFERENCE`)

## Fields an agent must not read

- `InstagramConnection.tokenCipher`, `tokenIssuedAt`, `tokenExpiresAt`
- OAuth `code`, `state`, and the Meta app secret
- `InstagramMedia` rows whose status is not `PUBLISHED`
- Captions, hashtags, cached media addresses, and child URLs after disconnect or deletion
- Instagram user id on a completed deletion record. That id is cleared after deletion succeeds.
- Confirmation codes, unless the person is looking up their own deletion status

## How the records connect

`InstagramMedia.promotedArtworkId` can point at one `Artwork`. The database allows only one Instagram row per artwork. `promotionKind` `INSTAGRAM_REFERENCE` means the artwork exists only as a reference to the Instagram post and must leave the public portfolio when the post or the connection is removed. `ARTIST_UPLOADED_ORIGINAL` means the artist’s own uploaded work stays.

Checking “Include in Selected Works” stores `INSTAGRAM_REFERENCE` on the Instagram row. It does not create an `Artwork` and it does not copy the Instagram image address into `Artwork.imageUrl`. `promotedArtworkId` stays empty. The public profile reads the Instagram row and renders the official embed beside the artist’s own Selected Works. The same post is not shown a second time on that page. If `promotedArtworkId` already points at a work in the native list, the embed is omitted.

A post enters Selected Works only when it is published, marked `INSTAGRAM_REFERENCE`, and the public-feed switches are on. Search reads published posts from connected artists. Withdrawing publication removes the post from Selected Works and from that search. Disconnect, deauthorize, and data deletion remove the reference. A deletion hold keeps a restored row hidden.

The same `externalMediaId` cannot be imported twice on one connection. Public search does not search Instagram outside connected artists.

PDF portfolio export stays a separate artist action. This interface does not generate a PDF.
