-- yaarzo-username-login-length-alignment
CREATE OR REPLACE FUNCTION public.yaarzo_private_username_email(_username text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT u.email::text
 FROM public.profiles p JOIN auth.users u ON u.id=p.id
 WHERE lower(p.username)=lower(btrim(_username))
 AND btrim(_username) ~ '^[A-Za-z0-9_]{2,40}$'
 LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.yaarzo_private_username_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.yaarzo_private_username_email(text) TO service_role;