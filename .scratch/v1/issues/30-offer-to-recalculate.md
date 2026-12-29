# 30: Offer to recalculate goals

**What to build:** When a user's weight has clearly changed, the app offers to update their goals.

**Blocked by:** 26 Weight trend, 28 Goal wizard for adults

**Status:** done

- [x] The offer appears when the weight trend is about 3 kg away from the weight the goals were calculated with
- [x] It shows the current and the new goals side by side
- [x] Goals change only when the user agrees
- [x] A dismissed offer doesn't return until the trend moves about another 3 kg
- [x] Users who set their goals by hand don't get the offer
- [x] The text is neutral about the change

## Comments

- From ticket 28: at the new weight, a stored aim of losing may not be allowed anymore. The offer has to follow the same rule, `canLoseWeight` in `shared/src/goal-wizard.ts`, which `isWizardAnswers` includes.

Decisions:

- **Threshold:** the offer appears when the trend is 3.0 kg or more above or below the weight of the goals. The trend is first rounded to one decimal, as Progress shows it.
- **Too few or old weights:** there is no offer without 2 weights in the last 30 days, today included, and one since the goals started. One on the day they started counts.
- **Lagging trend:** the latest weight also has to be nearer to the trend than to the weight of the goals. Otherwise a user who entered their real weight in the wizard would be offered goals for an old trend.
- **Dismissal:** the trend in the dismissed offer is stored with the goals, in `goals.dismissed_offer_weight`. So it holds on all devices, and new goals end it, also on the same day. The offer returns when the trend is 3.0 kg or more from that weight, up or down, and still 3.0 kg from the weight of the goals.
- **Late and repeated answers:** an answer contains the offer that the user saw. The API saves it only while that is still the offer. Otherwise it answers 412 and the page shows what is stored. Repeating the same answer changes nothing. Changes of one user's goals wait for each other. Agreeing after a dismissal on another device saves the goals.
- **Changed result:** these users get the offer, too. It shows their current goals, and says that the new ones don't include their change. The API finds out by calculating again with the earlier weight.
- **Answers that don't fit:** when losing weight is not allowed at the trend, or a teenager has turned 18, there are no new goals. A neutral text without the reason leads to the wizard, which explains it. "Keep my goals" works there, too.
- **Outside the limits:** with a weight or age that the wizard refuses, there is no offer, because the wizard could not help.
- **Age:** the stored age plus the full years since `answered_on`. It can be up to a year too low, which is at most 10 kcal for adults. A user aged 17 counts as 18 only when that is certain. The formula for teenagers also covers 18.
- **Same goals:** there is no offer when the new goals equal the current ones.
- **Start:** new goals count from the user's today, as in ticket 08. Earlier days keep theirs. After flying west, the offer waits until the latest goals apply.
- **Place:** a card on Progress, below the form for the weight, because only a logged weight moves the trend. It loads with the page, and after saving it appears together with "Weight saved". Nothing above it moves. Today does not show it.
- When the offer can't be loaded, the page works without it.

For later tickets:

- Ticket 31: `goalOffer` has new texts, and the first goals line in `settings.deleteAccount.removed` changed. The card also uses texts of `goalWizard.result`, `goals` and `progress.averages`.
- Ticket 34: the export has to include `dismissed_offer_weight` in `goals`.
- For some seconds during a deploy, or after a rollback, the previous version can replace goals on the same day without ending their dismissal.
