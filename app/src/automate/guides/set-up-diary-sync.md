# Set up the diary sync in Power Automate

You build one small flow for each principal. It has three parts: a timer, one request to Outlook, and one file save. You don't map, filter or reshape anything, because the app does all of that.

Allow about ten minutes for the first principal and three for each one after that, made by copying the first flow.

## Before you start

You need:

- The principal's **code** from the admin page's **Principals** table, for example `PRINCIPAL-A`.
- The principal's **email address**, for example `jane.smith@yourorg.gov.uk`.
- Access to the principal's calendar from your own Outlook. You can open their calendar in Outlook and see the meeting details.
- The shared folder open in File Explorer on your computer.

## 1. Make the folder

1. In File Explorer, open the shared folder.
2. Make these folders inside it, one inside the next: `automate` → `inbox` → `diary-sync` → `PRINCIPAL-A`. Use the principal's code for the last one, spelled exactly as the admin page shows it.
3. Right-click the `automate` folder and choose **Always keep on this device**.

## 2. Turn the setting on

1. Open the admin page.
2. Under **Office**, set **Power Automate** to **On: read diary updates from the automate folder**.
3. Click **Save**.

## 3. Create the flow

1. Go to [make.powerautomate.com](https://make.powerautomate.com).
2. In the left menu, click **Create**, then **Scheduled cloud flow**.
3. Set **Flow name** to `Diary sync · PRINCIPAL-A`.
4. Set **Repeat every** to `30` and choose **Minute**.
5. Click **Create**.

## 4. Add the request to Outlook

1. Under the **Recurrence** box, click **+**, then **Add an action**.
2. Search for `Send an HTTP request`. Pick the one under **Office 365 Outlook**. Don't pick the HTTP connector or the Office 365 Users one.
3. If it asks you to sign in, sign in as yourself.
4. Set **Method** to `GET`.
5. Build the **URI** box from five pieces, in this order. Paste pieces A, C and E as text. Add pieces B and D with the **fx** (insert expression) button: paste the expression, then click **Add**.

   **A.** Paste this, with the principal's email address in place of `jane.smith@yourorg.gov.uk`:

   ```text
   https://graph.microsoft.com/v1.0/users/jane.smith@yourorg.gov.uk/calendar/events?$filter=type%20eq%20'seriesMaster'%20or%20end/dateTime%20gt%20'
   ```

   **B.** Expression:

   ```text
   formatDateTime(addDays(utcNow(),-7),'yyyy-MM-ddT00:00:00')
   ```

   **C.** Paste:

   ```text
   '%20and%20start/dateTime%20lt%20'
   ```

   **D.** Expression:

   ```text
   formatDateTime(addDays(utcNow(),60),'yyyy-MM-ddT00:00:00')
   ```

   **E.** Paste:

   ```text
   '&$top=999&$select=id,iCalUId,type,seriesMasterId,originalStart,start,end,isAllDay,isCancelled,subject,location,locations,organizer,categories,showAs,sensitivity,importance,createdDateTime,lastModifiedDateTime,attendees,responseStatus,isOnlineMeeting,onlineMeetingProvider,onlineMeeting,hasAttachments,webLink,isOrganizer,responseRequested,allowNewTimeProposals,body,recurrence
   ```

   When you've finished, the box reads: piece A, a purple `formatDateTime(...)` token, piece C, a second purple token, then piece E. There are no spaces anywhere: `%20` stands for each space.

   The filter asks for each recurring series once, and the single meetings in the app's window. The app works out each series' dates in the window from its `recurrence`. One limit: Outlook's events list doesn't say when one meeting of a series was moved or cancelled on its own, so the app shows it at the series' usual time.
6. Leave **Body** empty. Leave **Content-Type** as it is.
7. Under **Advanced parameters**, add the header `Prefer` with this value:

   ```text
   outlook.timezone="UTC", outlook.body-content-type="text"
   ```

   It asks for each meeting's body as plain text. If your action has no header box, skip this step: the app then turns the body Outlook sends into plain text itself.

Don't change the `-7` or the `60`. The app works out the window from the file's name and expects those two numbers.

## 5. Add the file save

1. Under **Send an HTTP request**, click **+**, then **Add an action**.
2. Choose the **Create file** action that matches where the shared folder lives:
   - If the folder is in OneDrive, use **OneDrive for Business**: **Create file**.
   - If it's in a SharePoint site or a Teams channel, use **SharePoint**: **Create file**. Then pick the **Site Address** first.
3. **Folder Path**: click the folder icon and browse to `automate` → `inbox` → `diary-sync` → `PRINCIPAL-A`.
4. **File Name**: click **fx**, paste this expression, then click **Add**:

   ```text
   concat(utcNow('yyyyMMddTHHmmss'), 'Z.json')
   ```

5. **File Content**: click the lightning-bolt icon (dynamic content). Under **Send an HTTP request**, choose **Body**.
6. Click **Save**, at the top right.

That's the whole flow: **Recurrence** → **Send an HTTP request** → **Create file**.

## 6. Test it

1. Click **Test**, choose **Manually**, then click **Test** and **Run flow**.
2. Wait for green ticks on all three steps.
3. In File Explorer, open `automate/inbox/diary-sync/PRINCIPAL-A`. A file such as `20261124T091512Z.json` appears within a minute or two.
4. Open Outer Office, signed in as someone who can import, and choose the principal. Within one sync, the diary fills in and the log shows **Power Automate sync: … added**. The file then disappears from the folder.

If something is wrong, the app says so in **Needs action** → **Diary update can't be used**. The **Import** screen shows the reason.

## More principals

1. On the flow's page, click **Save As** and name the copy `Diary sync · PRINCIPAL-B`.
2. In the copy, change the email address in the **URI** and the **Folder Path**. Make the `PRINCIPAL-B` folder first, as in step 1.
3. Turn the copy on: **Turn on**, at the top.

## When it goes wrong

| What you see | What it means | What to do |
|---|---|---|
| **Send an HTTP request** fails with `403` or `ErrorAccessDenied` | Your account can't read that calendar through Outlook's connector | Ask the principal to share their calendar with you with **Can view all details**, or higher. Wait an hour and run the test again. If it still fails, the flow has to run under an account that owns the calendar: use `/me/calendar/events` in piece A in place of `/users/…/calendar/events`. |
| **Send an HTTP request** fails with `400` and mentions the URI | A piece of the URI is wrong, or has a space in it | Compare the box with step 4.5. The two expressions must be purple tokens, not typed text. |
| The action refuses the URI as not supported | The URI doesn't start with `/users/…/calendar/` or `/me/calendar/` | Use the URI in step 4.5 exactly. The connector only accepts addresses that start this way. |
| **Create file** fails: folder not found | The folder isn't there, or the path was typed by hand | Make the folder (step 1), then pick it again with the folder icon. |
| The Automate page says *Part of the diary* | Outlook split its answer into pages, even with `$top=999`. The flow saves only the first page, so the app updates only the days it covers | Check that piece E ends with `&$orderby=start/dateTime`. If it does and this keeps happening, the diary is too big for one page: tell the office's developer. |
| The Automate page says *… not in date order … nothing is marked gone* | Outlook split its answer into pages, and the URI isn't the one in step 4.5. The app updated the meetings in the file, but marked none gone | Rebuild the URI from pieces A to E. |
| The Automate page says *N meetings were left as they were* | The app couldn't read those meetings, so it kept what it had for them and updated the rest. The note gives the first reason | If it says *Check the $select*, put piece E back exactly as given. Otherwise nothing needs doing: the next run tries again. If it is still there after a day, tell the office's developer. |
| The Automate page says *Outlook sent its events list in pages … nothing was marked gone* | The URI has no `$filter`, so Outlook sent more meetings than fit on one page. The app updated the meetings in the file, but marked none gone | Rebuild the URI from pieces A to E. |
| The app says *a recurring series has no recurrence* | `recurrence` is missing from the end of piece E. Single meetings still update; recurring ones are left as they were | Put piece E back exactly as given. |
| The app says *it is not a list of Outlook events* | **Create file** saved something other than the answer from Outlook | In step 5, set **File content** to **Body** from **Send an HTTP request**. |
| The app says *no principal has the code …* | The folder under `diary-sync` isn't named with a principal's code | Rename the folder to the principal's code, or add a principal with that code on the admin page. |
| The app says *it would mark N of M events gone, so it was held back* | The file is missing most of the diary, often because it was the wrong calendar | Open **Import** and click **Review this update**: it lists what would be added and marked gone. If it's right, tick the box and apply it as the new baseline. Gone meetings keep their notes, and come back if they reappear. If it's wrong, check the email address in the URI. |
| The app says *series changed shape* | A recurring series came back in a way the app can't match meeting for meeting, so it doesn't know which notes go where | Open **Import** and click **Review this update**. It lists the series. If it's right, tick the box and apply it. The old meetings are marked gone with their notes, and the new ones are added. |
| No file appears, but the flow ran | OneDrive hasn't synced it to your computer yet | Wait a few minutes. Check that `automate` is set to **Always keep on this device**. |
