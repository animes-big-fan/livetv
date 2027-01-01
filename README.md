# RBX LiveTV

A responsive browser-based live TV directory with Supabase-backed accounts, membership, community chat and manual bKash payment review.

## Website and backend
- GitHub Pages frontend: https://rabbi.asf.run/
- Supabase project: https://supabase.com/dashboard/project/ucengeccmnlfaznbbetk
- Supabase project ref: `ucengeccmnlfaznbbetk`
- The browser uses only the public publishable key. Never put a service-role key in this repository.

## Features
- Existing IPTV-org M3U directory, search, categories, favorites and HLS player retained.
- Username/password accounts; usernames are 3–24 letters, numbers or underscores. Passwords must be at least 8 characters.
- New accounts receive a 10-minute trial.
- Membership: ৳10/30 days, ৳20/2 months, ৳30/3 months, ৳100/1 year.
- bKash Personal: 01620583493. Payment is manually verified by the owner before approval.
- Community chat with server-side spam throttling and automatic cleanup.
- Four-character verification codes, lifetime approved spend tracking, and one five-month coupon per cumulative ৳1000 milestone.
- Admin payment approval and member account creation.

## One-time admin setup (required)
The initial admin must be provisioned in Supabase Auth by the project owner; public registration intentionally reserves the username `admin`.

1. Open Supabase Dashboard → Authentication → Users → Add user.
2. Create a confirmed user with email `admin@users.rbxlive.invalid` and the owner-chosen password.
3. Open SQL Editor and run:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where lower(email) = 'admin@users.rbxlive.invalid';
```

4. Sign in to the website as `admin`. Change the initial password after first login if it was temporary.

Do not set `role` in user metadata. The admin role must remain in Auth app metadata.

## Payment workflow
Members send bKash payment to the number above, then submit sender number and transaction ID. The owner checks the transaction independently and approves or rejects it in the Admin dashboard. Never approve an unverified transaction.

## Important limitations
- The player uses third-party public stream URLs. A static GitHub Pages site cannot fully protect those stream URLs from being copied or bypassed; the 10-minute trial and membership gate controls the website UI, not the upstream stream itself. Strong paywall enforcement requires a private stream origin or a backend proxy that issues short-lived signed playback URLs.
- The app does not store or rebroadcast video. Channel availability, rights, geo-blocking and playback support are controlled by third-party providers.
- Password recovery is handled by contacting rbbyte@proton.me; automated email reset is not configured.
- Payment request records are automatically deleted after 30 days. Aggregate lifetime approved spend and reward milestone counters remain for coupon eligibility.
- Chat history is cleaned up by the scheduled database job; the browser displays only the latest 50 messages.
- Supabase security lint currently reports four SECURITY DEFINER RPC warnings because authenticated users need to call protected membership/chat functions. The functions enforce user/admin checks, but review these warnings before handling real customer payments.

## Playlist source
https://github.com/iptv-org/iptv
