import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const cache = new Map(); // 'bucket:path' -> { url, exp }

const fresh = (path, bucket) => {
  const c = path && cache.get(`${bucket}:${path}`);
  return c && c.exp > Date.now() ? c.url : null;
};

// Private chat photos need a short-lived link before they can be displayed.
export function useSignedUrl(path, bucket = 'media') {
  const [url, setUrl] = useState(() => fresh(path, bucket));

  useEffect(() => {
    if (!path) return setUrl(null);
    const hit = fresh(path, bucket);
    if (hit) return setUrl(hit);
    let alive = true;
    supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!data?.signedUrl) return;
        cache.set(`${bucket}:${path}`, { url: data.signedUrl, exp: Date.now() + 55 * 60 * 1000 });
        if (alive) setUrl(data.signedUrl);
      });
    return () => {
      alive = false;
    };
  }, [path, bucket]);

  return url;
}
