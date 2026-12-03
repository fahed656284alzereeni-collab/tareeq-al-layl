-- Allow signed-in Mersal users to share presence and low-latency game events
-- only inside the dedicated driving world channel.
create policy "mersal_driving_world_presence_read"
on realtime.messages
for select
to authenticated
using (
  extension = 'presence'
  and realtime.topic() = 'mersal-driving-world-v1'
);

create policy "mersal_driving_world_presence_send"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'presence'
  and realtime.topic() = 'mersal-driving-world-v1'
);

create policy "mersal_driving_world_broadcast_read"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and realtime.topic() = 'mersal-driving-world-v1'
);

create policy "mersal_driving_world_broadcast_send"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and realtime.topic() = 'mersal-driving-world-v1'
);
