# Draft only. Not submitted. Not legal advice. Not an approval.

Status checked 2026-12-05, still not submitted. This design branch does not contain the artist Instagram login or the connection tables. The committed sync code is on `feat/rob-v6-discover-instagram`. A later uncommitted copy sits in the `feat/rob-instagram-production-rc` worktree. The open-call crawler in this branch calls `graph.facebook.com/v21.0` and is a different feature. The v6 login constants name Graph `v27.0`, while some media reads in that same branch still call `v21.0`. Native gallery cards remain off. Do not describe the login, the 26-post sync, or the native card as live on this branch.

ROB (Role of Bridge), https://rob-roleofbridge.com, is an artist discovery service. An artist connects their own Instagram professional account and chooses which of their own posts may appear. ROB does not search Instagram at large, does not scrape the web, and does not republish another person's media.

The product uses those chosen works inside services that are independent of an Instagram feed widget:

- the artist connects their own professional account
- the artist gives an explicit consent before a work is shown
- a place to find artists and search recent works by the original publish time
- an artist portfolio
- a way for galleries and artists to meet
- open calls and exhibition opportunities
- an artist community
- a link back to the original post and its source
- withdrawal of consent and removal when a post is deleted
- ROB's own exhibition layout, separate from an Instagram feed widget
- a later matching aid between artists and exhibition opportunities

Official Instagram embeds remain available. A native gallery card is a separate display, and it stays off until Meta confirms the allowed range. ROB will not treat a returned media URL as permission to download, store, or publicly republish the file.

Question for Meta: under Developer Policy 6.2 and the Instagram Platform Terms, may an artist-authorized app show that artist's own chosen public media inside this discovery, portfolio, and exhibition service, with attribution, or is prior written permission or App Review required before any public native card?

ROB will not submit this note, turn on native cards, or change production until that answer and a separate user approval exist.

Official path, not used in this change: Meta App Review at https://developers.facebook.com/apps/ and Developer Support at https://developers.facebook.com/support/. Policy text: https://developers.facebook.com/devpolicy/
