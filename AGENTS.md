<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Hotel organization uses the shared hotels array order and chain field; commit placement-only updates atomically to preserve concurrent contact and access edits.
- Use the shared hotel-access transformation for bulk controls so connection status and all main/extra credentials change together.
- Hotel organization drag-and-drop uses dnd-kit with keyboard sensors and explicit group/order controls for accessible alternatives.
- Content routes use the shared hotelPageHead helper to keep unique page metadata complete and consistent.
