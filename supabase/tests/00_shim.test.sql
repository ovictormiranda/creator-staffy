-- O calço imita o Supabase: auth.uid() devolve o usuário da sessão, e nada para anon.
DO $$
DECLARE u uuid := '11111111-1111-1111-1111-111111111111';
BEGIN
  INSERT INTO auth.users (id, email) VALUES (u, 'a@teste');
  PERFORM testes.como(u);
  ASSERT auth.uid() = u, 'auth.uid() deveria ser o usuário da sessão';
  ASSERT current_user = 'authenticated', 'deveria estar no papel authenticated';
  PERFORM testes.como_anon();
  ASSERT auth.uid() IS NULL, 'anon não tem usuário';
  ASSERT current_user = 'anon', 'deveria estar no papel anon';
END $$;
