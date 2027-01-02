-- RB-ByTE TV chat filter seed terms.
-- Safe to run more than once: existing terms are not duplicated.
-- The live chat RPC reads public.chat_blocked_terms on every send.

insert into public.chat_blocked_terms (term)
select v.term
from (values
  ('fucking'),
  ('fucker'),
  ('bullshit'),
  ('dickhead'),
  ('dick'),
  ('pussy'),
  ('cunt'),
  ('crap'),
  ('slut'),
  ('whore'),
  ('jerk'),
  ('moron'),
  ('dumbass'),
  ('jackass'),
  ('খানকি'),
  ('মাগী'),
  ('চুদা'),
  ('চোদন'),
  ('চোদাচুদি'),
  ('বালছাল'),
  ('হারামি'),
  ('শুয়োরের বাচ্চা'),
  ('বোকাচোদা'),
  ('বাঞ্চোদ'),
  ('চুতিয়া'),
  ('khanki'),
  ('magi'),
  ('choda'),
  ('chudi'),
  ('chodon'),
  ('balchal'),
  ('harami'),
  ('haramjada'),
  ('shuarer baccha'),
  ('kuttar baccha'),
  ('madarchod'),
  ('bokachoda'),
  ('banchod'),
  ('chutiya')
) as v(term)
where not exists (
  select 1
  from public.chat_blocked_terms t
  where lower(t.term) = lower(v.term)
);
