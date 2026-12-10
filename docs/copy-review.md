# Gacha Santa copy review

Reviewed: `site/i18n/en.json` and `site/i18n/zh-TW.json` (both read in full, 170 keys each, identical key sets, placeholders match key for key). Also checked `site/i18n-runtime.js` (plural logic) and `api/santa.js` (what is stored) to test the copy's claims.

Two facts from the code that the brief did not mention and that change some verdicts:
- There is an optional **email** field. It appears when the server has `RESEND_API_KEY` and `EMAIL_FROM` set, stores the address, and sends personal links through Resend. The privacy answer does not mention it.
- The organizer can also store a **budget** and **exchange date**. The privacy answer does not mention these either.

## Must fix

| key | language | current | suggested | why |
|---|---|---|---|---|
| faq.secret.a | en | No. Each match is only shown to the person it belongs to. The organizer can see who has opened their capsule, not what was inside. | Not on their own. Each match is shown only to the person it belongs to, and the organizer only sees who has opened their capsule. One exception: if someone is locked out, an organizer can make them a new personal link, and whoever opens that link sees that person's match. | A flat "No" overstates it. desk.relink.help admits the organizer can see a match. |
| faq.secret.a | zh-TW | 看不到。抽籤結果只會顯示給本人。主揪只看得到誰已經打開扭蛋，看不到裡面是誰。 | 一般情況下看不到。抽籤結果只會顯示給本人，主揪只看得到誰已經打開扭蛋。唯一的例外：有人進不來時，主揪可以幫他產生新的專屬連結，而打開這條連結的人就會看到他的抽籤結果。 | Same overclaim as the English. |
| faq.privacy.a | en | Only what people type: the party name, names and gift hints. No tracking and no ads. A party deletes itself 60 days after its last change, and its organizer can delete it at any time. | Only what people type: the party name and details, names, gift hints, and an email address if someone chooses to add one. No tracking and no ads. A party deletes itself 60 days after its last change, and its organizer can delete it at any time. | The code stores email, budget and date too. The word "Only" makes the current answer untrue. (If email stays off in production, drop the email clause.) |
| faq.privacy.a | zh-TW | 只有大家自己輸入的內容：活動名稱、名字和願望小提示。沒有追蹤，也沒有廣告。活動在最後一次更動的 60 天後會自動刪除，主揪也可以隨時刪除。 | 只有大家自己輸入的內容：活動名稱和活動資訊、名字、願望小提示，以及自己選填的 Email。沒有追蹤，也沒有廣告。活動在最後一次更動的 60 天後會自動刪除，主揪也可以隨時刪除。 | Same reason as the English. |
| foot.privacy | en | No tracking. Parties delete themselves after 60 days. | No tracking. Parties delete themselves 60 days after the last change. | The deletion clock restarts on every change. "After 60 days" sounds like 60 days from creation. |
| foot.privacy | zh-TW | 不追蹤。活動 60 天後自動刪除。 | 不追蹤。活動最後一次更動 60 天後自動刪除。 | Same reason as the English. |
| reveal.replay | zh-TW | 再轉一次 | 重看一次 | 「再轉一次」reads as "spin again for a new result", which could make people think they can re-roll. The English says replay. |
| join.already | en | Already signed up? Open your personal link, or ask an organizer for a new one. | Already joined? Open your personal link, or ask an organizer for a new one. | The meta and hero promise "no sign-up", then the join page asks "Already signed up?" Use "join" for this action everywhere (rows below). |
| closed.body | en | Sign-ups for this party are closed. If you signed up, open your personal link, or ask an organizer for a new one. | This party is closed to new names. If you already joined, open your personal link, or ask an organizer for a new one. | Same sign-up vs. join conflict. |
| desk.opened | en | (string is fine) | Keep the string, but call `t('desk.opened', { k, n, count: k })` | `t()` picks the plural form from `count`, or from `n` if there is no count. Keyed on n=5, it would print "1 of 5 have opened". I could not find the call site; the desk UI is not wired to i18n yet. |

## Should improve

| key | language | current | suggested | why |
|---|---|---|---|---|
| wait.host | en | Share the invite link below. When everyone has signed up, draw the names from the organizer desk. | Share the invite link below. When everyone has joined, draw the names from the organizer desk. | Use "join", not "sign up" |
| wait.guest | en | When everyone has signed up, {name} draws the names. This page updates by itself. | When everyone has joined, {name} draws the names. This page updates by itself. | Use "join", not "sign up" |
| wait.guest.anon | en | When everyone has signed up, an organizer draws the names. This page updates by itself. | When everyone has joined, an organizer draws the names. This page updates by itself. | Use "join", not "sign up" |
| err.who | en | This browser is not signed up for the party. Use your personal link. | This browser has not joined this party. Open your personal link, or ask an organizer for a new one. | Uses "join", and gives a way out for someone who lost their link |
| desk.draw.ask2 | en | Sign-ups close and everyone can open their capsule. | Nobody new can join, and everyone can open their capsule. | Uses "join", plainer |
| desk.undo.ask | en | Erase every match and reopen sign-ups? | Erase every match and let people join again? | Use "join", not "sign up" |
| desk.announce.text | en | 🎁 Names are drawn for {title}! Open {link} in the same browser you signed up with (or use your personal link) and turn the crank to see who you got. Shh. | 🎁 Names are drawn for {title}! Open {link} in the same browser you joined with (or use your personal link) and turn the crank to see who you got. Shh. | Use "join", not "sign up" |
| meta.desc | en | (161 chars, ends "No sign-up, no email, no app.") | Free Secret Santa generator with a capsule machine. Friends join by link, the organizer draws, and each person cranks out one name. No sign-up, no app. | Brings it to 151 chars, so it is not cut off. Dropping "no email" also avoids a clash with the optional email field |
| faq.lost.a | en | The organizer can make them a new personal link from the organizer desk. | An organizer can make them a new personal link from the organizer desk. Their old link stops working, so send the new one only to them. | Says what happens to the old link and warns that whoever has the new link sees the match |
| faq.lost.a | zh-TW | 主揪可以在「主揪專區」幫他產生一條新的專屬連結。 | 主揪可以在「主揪專區」幫他產生一條新的專屬連結。舊連結會失效，新連結請只傳給他本人。 | Same reason as the English |
| how.2.d | en | They open the link and type a name and a gift hint. A capsule lands in the machine for each person. | They open the link and type their name, plus a gift hint if they like. A capsule lands in the machine for each person. | The gift hint is optional |
| how.2.d | zh-TW | 朋友點開連結，輸入名字和願望小提示。每多一個人，扭蛋機裡就多一顆扭蛋。 | 朋友點開連結，輸入名字，也可以留個願望小提示。每多一個人，扭蛋機裡就多一顆扭蛋。 | The gift hint is optional |
| ready.body | en | Names are drawn. Check nobody is looking over your shoulder, then press the button or spin the yellow crank yourself. | Names are drawn. Make sure nobody is peeking, then press the button or turn the yellow crank yourself. | Shorter, and "turn the crank" matches the button |
| play.spin.body | en | Drag the yellow handle round and round. | Drag the yellow crank round and round. | Same part, same name: call it "crank" everywhere |
| play.spin.body.motion | en | Drag the yellow handle round and round, or give the phone a good shake or twist. | Drag the yellow crank round and round, or give your phone a good shake or twist. | Same part, same name: call it "crank" everywhere |
| play.spin.body | zh-TW | 按住黃色把手，一圈一圈地轉。 | 按住黃色旋鈕，一圈一圈地轉。 | Other strings call this part 旋鈕, so 把手 should match |
| play.spin.body.motion | zh-TW | 按住黃色把手一圈一圈地轉，或是用力搖一搖、轉一轉手機。 | 按住黃色旋鈕一圈一圈地轉，或是用力搖一搖、轉一轉手機。 | Same as above |
| desk.undo | zh-TW | 重新抽籤 | 取消抽籤 | The action wipes the matches and reopens joining. 重新抽籤 sounds like it draws again right away |
| desk.undo.yes | zh-TW | 確定重來 | 確定取消 | Matches the label above |
| desk.relink | en / zh-TW | New personal link / 新的專屬連結 | Make a new personal link / 產生新連結 | It is a button, so it should start with a verb |
| desk.kick.yes | en / zh-TW | Yes / 確定 | Yes, remove / 確定移除 | A destructive confirm should name the action, like the other confirms |
| copy.fail | en | Press copy on your keyboard | Could not copy. Select the link and copy it yourself. | The current text does not say that copying failed, and phones have no keyboard copy key |
| copy.fail | zh-TW | 請用鍵盤複製 | 複製失敗，請手動選取連結複製。 | Same reason as the English |
| err.cannot | en | That is not possible for this person. | You can't do that for this person. Refresh the page and try again. | Gives a next step (the cause is usually an out-of-date view) |
| faq.email.a | en | No. They join with just a name. Each browser remembers its person, and everyone gets a personal link in case they switch devices. | No. They join with just a name. Their browser remembers them, and everyone gets a personal link for opening their capsule on another device. | "Each browser remembers its person" is awkward |
| join.invited.anon | zh-TW | 你被邀請參加了。 | 你收到一份交換禮物邀請！ | Passive 被 reads like a translation |
| leave.ask | zh-TW | 要把名字拿出來嗎？ | 要把你的名字從扭蛋機拿出來嗎？ | Without the machine, 拿出來 does not say where the name comes out of |
| edit.title | zh-TW | 修改名字或願望 | 修改名字或願望小提示 | Use the same term as the join form |
| reveal.hint | zh-TW | 對方的願望：{wish} | 對方的願望小提示：{wish} | Use the same term as the join form |
| err.name_taken | zh-TW | 已經有人用這個名字了，要不要加個代號？ | 已經有人用這個名字了，要不要加上姓氏或綽號？ | 代號 means "code name". The English asks for an initial (medium confidence) |
| err.slow_down | zh-TW | 這個網路的嘗試次數太多了，請過幾分鐘再試。 | 操作太頻繁了，請過幾分鐘再試一次。 | 這個網路的嘗試次數 is translationese. 操作太頻繁 is the usual Taiwanese wording (high confidence) |
| wait.title | zh-TW | {name}，你加入了！ | {name}，歡迎加入！ | Sounds more natural |
| desk.date / chip.date | en | Exchange | Exchange day | "Exchange" alone is unclear as a label. The placeholder "Dec 20 at dinner" shows it means a date |

## Terms

| concept | English | zh-TW | deviations found |
|---|---|---|---|
| the event | party | 活動 (交換禮物 in start.title is fine) | none |
| organizer | organizer (use "an organizer" when it could be any co-organizer) | 主揪 | none. 主揪 is the right Taiwanese term (high confidence) |
| owner | the person who started the party | 開活動的人 | none |
| organizer screen | organizer desk | 主揪專區 | none |
| adding yourself | join, drop your name in | 加入, 把名字丟進來 (報名 is fine in zh) | en: sign up / signed up / sign-ups in join.already, closed.body, wait.*, err.who, desk.draw.ask2, desk.undo.ask, desk.announce.text |
| capsule, machine | capsule, capsule machine | 扭蛋, 扭蛋機 | none |
| crank | crank (verb: turn) | 旋鈕 (verb: 轉) | en: "handle" in play.spin.body*; "spin" in ready.body and play.spin.title*. zh: 把手 in play.spin.body* |
| token | token (verb: drop in) | 代幣 (verb: 投入, 投進) | added with the token step; see the second pass |
| coin slot | coin slot | 投幣口 | none |
| draw | draw the names | 抽籤 | zh: desk.undo 重新抽籤 |
| result | match | 抽籤結果 | none |
| personal link | personal link | 專屬連結 | none |
| invite link | invite link | 邀請連結 | none |
| gift hint | gift hint (short form "hint" is OK) | 願望小提示 | zh: 願望 in edit.title and reveal.hint |

On 交換禮物抽籤 and 小天使與小主人: they are different games. Do not use 小天使 terms in the UI. Taiwanese sites in this niche use 交換禮物抽籤 (for example the miniwebtool zh-tw tool and TVBS's guide to gift-exchange games), which supports the current hero.title.

## Search and social

| key | language | recommended | chars |
|---|---|---|---|
| meta.title | en | Secret Santa Generator (free, no sign-up) \| Gacha Santa | 55 (keep as is) |
| meta.desc | en | Free Secret Santa generator with a capsule machine. Friends join by link, the organizer draws, and each person cranks out one name. No sign-up, no app. | 151 (was 161) |
| og.title | en | Gacha Santa: the Secret Santa generator with a capsule machine | 62 (keep; OG titles can be longer) |
| og.desc | en | Drop your names in, draw, and crank out who you're gifting to. Free, no sign-up. | 80 (keep) |
| hero.title | en | Secret Santa generator | 22 (keep) |
| hero.sub | en | Everyone drops their name in the capsule machine. The organizer draws, then each person cranks out the name they're gifting to. Free, no sign-up, no app. | 153 (says what the name means) |
| meta.title | zh-TW | 聖誕交換禮物抽籤產生器｜免費、免註冊｜Gacha Santa | 30 chars, about 24.5 full-width (was 28.5). Adds 聖誕 and fixes the awkward 免註冊、免費的 order. 交換禮物抽籤 is still an exact substring |
| meta.desc | zh-TW | 免費的線上交換禮物抽籤工具，聖誕節、公司聚餐都適用。朋友點連結加入，主揪按下抽籤，每個人轉一顆扭蛋，看看自己要送禮物給誰。免註冊、免下載 App。 | about 71 full-width. Adds the office use case and drops 免 Email to avoid the optional-email clash |
| og.title | zh-TW | Gacha Santa：用扭蛋機抽交換禮物 | about 15.5 (keep) |
| og.desc | zh-TW | 把名字丟進扭蛋機，抽籤，再轉出你要送禮物的人。免費、免註冊。 | 30 (keep) |
| hero.title | zh-TW | 交換禮物抽籤產生器 | 9 (keep. 產生器 is Taiwanese usage; 生成器 would read as mainland) |
| hero.sub | zh-TW | 大家把名字丟進扭蛋機，主揪按下抽籤，每個人再轉出一顆扭蛋，裡面就是你要送禮物的人。免費、免註冊、免下載。 | 52 (keep) |

## Looks good

- The machine labels (SECRET SANTA / FREE / "1 turn\neach", 交換禮物 / 免費 / "一人\n一次"), "Warming up the machine…" / 扭蛋機暖機中…, and "One name each. No peeking." are short, on theme and clear. Keep them.
- desk.relink.help is honest and exact in both languages. Use it as the model for the FAQ fixes above. The zh file's core terms (主揪, 主揪專區, 專屬連結, 願望小提示, NT$500, 12/20 聚餐, 貼到群組) read as natural Taiwanese. Full-width punctuation is consistent: a script found no half-width punctuation in the Chinese text.
- The confirm pairs (Yes, draw / Not yet; 確定抽籤 / 再等等) and most error messages already say what went wrong and what to do next.

## Second pass: token and QR strings

Scope: the nine new keys only, in both files. Checked against `site/app.js` (renderHostInvite, the ready view, toast) and `site/play.js` (makeToken, setWaiting). Two code facts that change verdicts:
- A dragged token counts as dropped when it is released anywhere over the machine frame (`overMachine` tests the whole frame), not only over the slot.
- The invite link and its QR toggle stay on the organizer desk after the draw (the `host-invite` region does not depend on `party.status`). After the draw, a new phone that scans the code lands on the closed page, so it cannot join.

| key | language | current | verdict or suggested text | why |
|---|---|---|---|---|
| ready.body | en | Names are drawn. Make sure nobody is peeking, then drop your token in the coin slot. | Keep | Plain, says what to do and where. Replaces the first-pass ready.body row, which was written for the old button. |
| ready.body | zh-TW | 籤抽好了。先確認旁邊沒人偷看，再把你的代幣投進投幣口。 | Keep | Natural Taiwanese, full-width punctuation, same terms as the rest. |
| ready.go | en | Drop my token in | Keep | Screen readers get the action. First person matches "I'm in" and "Turn it for me". |
| ready.go | zh-TW | 投入我的代幣 | 投入代幣 | 我的 carries over the English "my". Chinese button names normally drop it. Low priority. |
| ready.token.help | en | Tap your token, or drag it to the slot. | Tap your token, or drag it onto the machine. | The code accepts a drop anywhere on the machine. "The slot" is a small target and suggests you must aim at it. |
| ready.token.help | zh-TW | 點一下代幣，或把它拖到投幣口。 | 點一下代幣，或把它拖到扭蛋機上。 | Same reason as the English. |
| play.locked | en | Locked. Drop your token in first. | Keep | Six words, readable in 2.6 seconds. It appears right after they touch the crank, so "Locked" needs no subject. |
| play.locked | zh-TW | 鎖住了，先投代幣才能轉。 | Keep | Short, natural, says why and what to do. |
| how.3.d | en | When everyone is in, the organizer draws. Each person drops in a token, turns the crank, and a capsule pops open with one name. | Keep | Matches "crank" and the new token step. "Everyone is in" matches join.count. |
| how.3.d | zh-TW | 人到齊後，主揪按下抽籤。每個人投入代幣、轉動旋鈕，扭蛋打開，裡面就是一個名字。 | 人到齊後，主揪按下抽籤。每個人投入代幣、轉動旋鈕，打開扭蛋就知道要送禮物給誰。 | 「扭蛋打開，裡面就是一個名字」 switches subject mid-sentence and 一個名字 is a literal "one name". The rewrite says what the name means, like hero.sub. |
| desk.qr | en | Show a QR code to scan | Keep | Link-style button, says what it does. |
| desk.qr | zh-TW | 顯示 QR Code 讓朋友掃描 | Keep | QR Code is the usual Taiwanese spelling. Spacing matches "App" and "Gacha Santa" elsewhere. |
| desk.qr.hide | en | Hide the QR code | Keep | Clear opposite of desk.qr. |
| desk.qr.hide | zh-TW | 收起 QR Code | Keep | 收起 is the natural word for collapsing a panel. |
| desk.qr.label | en | QR code for the invite link | Keep | Good accessible name: says what the code contains. |
| desk.qr.label | zh-TW | 邀請連結的 QR Code | Keep | Same. |
| desk.qr.help | en | Friends in the room can scan this with their phone camera. | Keep | True before and after the draw. |
| desk.qr.help | zh-TW | 在場的朋友用手機相機掃一下就能加入。 | 在場的朋友用手機相機掃一下，就能打開邀請連結。 | 就能加入 is untrue after the draw, because the QR is still offered and new people cannot join (closed.body). Better fix in code: hide the QR toggle once names are drawn. Then keep this zh string and add "to join" to the English. |

Terms to add to the table above: token = 代幣, coin slot = 投幣口, the action = "drop in" / 投入 or 投進. A search of both files found these used the same way in all four places each. No "handle" or 把手 is left in either file; the crank is "crank" / 旋鈕 everywhere.

On 代幣 and 投幣口: both are what a Taiwanese reader expects. 投幣口 is the standard label on vending and arcade machines (high confidence). 代幣 is the everyday word for a round physical token, from arcade tokens and Taipei Metro's blue single-journey 代幣, which Taiwanese media covered widely when it was retired in 2026 (high confidence). One nuance: real Taiwanese capsule machines take NT$10 coins (硬幣), but this is a personal coin with an initial, so 代幣 is the right word.
