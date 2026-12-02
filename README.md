# Alvin & Joan - wedding photo album

```
index.html   structure of the page
style.css    colours, layout, look
app.js       camera, frames, upload, download, delete (edit CONFIG at the top)
images/      hero.jpg + frame-1..3.jpg (swap these for your own photos)
```

## Run it
Put the whole folder online (Netlify Drop, Vercel or Cloudflare Pages) and make a QR code of the link.
The camera and frames need **https**. To test on your computer, do not double-click index.html - run
`python3 -m http.server` in this folder and open http://localhost:8000.

## Supabase (SQL Editor > New query > Run)
```sql
insert into storage.buckets (id, name, public, file_size_limit)
values ('wedding-photos', 'wedding-photos', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "guests upload" on storage.objects;
drop policy if exists "guests list"   on storage.objects;
drop policy if exists "guests delete" on storage.objects;

create policy "guests upload" on storage.objects for insert to anon with check (bucket_id = 'wedding-photos');
create policy "guests list"   on storage.objects for select to anon using (bucket_id = 'wedding-photos');
create policy "guests delete" on storage.objects for delete to anon using (bucket_id = 'wedding-photos');
```
