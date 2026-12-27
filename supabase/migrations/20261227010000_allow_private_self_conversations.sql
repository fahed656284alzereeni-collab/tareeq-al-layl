-- Allow a user's private self-chat while keeping ordinary direct chats unchanged.
drop policy if exists conversations_insert_participant on public.conversations;
create policy conversations_insert_participant on public.conversations
for insert to authenticated
with check (
  (user_one = user_two and user_one = (select auth.uid()) and is_group = false)
  or
  (user_one <> user_two and ((select auth.uid()) = user_one or (not is_group and (select auth.uid()) = user_two)) )
);
