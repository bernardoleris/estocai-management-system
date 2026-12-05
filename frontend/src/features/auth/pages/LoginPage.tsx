import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../../../api/http'
import { useAuth } from '../../../auth/useAuth'
import './LoginPage.css'

const currentYear = new Date().getFullYear()

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loginName, setLoginName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const passwordChanged = (location.state as { passwordChanged?: boolean } | null)?.passwordChanged

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(loginName, password)
      const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
      navigate(destination || '/', { replace: true })
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 400 && reason.message === 'Invalid login or password!') {
        setError('Usuário/e-mail ou senha inválidos.')
      } else {
        setError(reason instanceof ApiError ? reason.message : 'Não foi possível entrar. Tente novamente.')
      }
    } finally { setSubmitting(false) }
  }

  return (
    <main className="auth-entry">
      <section className="auth-entry__story" aria-labelledby="auth-story-title">
        <div className="auth-entry__story-inner">
          <div className="auth-entry__brand"><span className="brand-mark" aria-hidden="true">e</span><span>estocaí</span></div>
          <div className="auth-entry__copy">
            <h1 id="auth-story-title">Seu estoque em dia. Seu negócio em movimento.</h1>
            <p>Vendas, produtos e alertas em um só lugar — para você decidir com segurança e seguir em frente.</p>
          </div>
          <div className="auth-entry__preview" role="img" aria-label="Vendas atualizam o estoque, e os alertas ajudam a acompanhar o que precisa de reposição.">
            <div className="auth-entry__preview-heading">
              <div><span>ROTINA DE OPERAÇÃO</span><strong>Do registro ao acompanhamento</strong></div>
              <span className="auth-entry__register-mark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            </div>
            <ol className="auth-entry__flow">
              <li><span className="auth-entry__flow-node" aria-hidden="true" /><span><strong>Registrar vendas</strong><small>Itens, clientes e pagamentos</small></span></li>
              <li><span className="auth-entry__flow-node" aria-hidden="true" /><span><strong>Atualizar o estoque</strong><small>Vendas concluídas e movimentações</small></span></li>
              <li><span className="auth-entry__flow-node" aria-hidden="true" /><span><strong>Acompanhar alertas</strong><small>Visibilidade para reposições</small></span></li>
            </ol>
          </div>
          <footer className="auth-entry__story-footer"><span>Controle que acompanha o seu ritmo</span><span>© {currentYear} Estocaí</span></footer>
        </div>
      </section>
      <section className="auth-entry__panel" aria-labelledby="auth-form-title">
        <div className="auth-entry__form-wrap">
          <div className="auth-entry__heading"><h2 id="auth-form-title">Acesse sua conta</h2><p>Entre para acompanhar sua operação.</p></div>
          {passwordChanged && <div className="password-success" role="status">Senha alterada. Entre novamente com a nova senha.</div>}
          <form className="auth-entry__form" onSubmit={(event) => void handleSubmit(event)}>
            <label htmlFor="login">Usuário ou e-mail</label><input id="login" name="login" autoComplete="username" value={loginName} onChange={(event) => setLoginName(event.target.value)} required />
            <label htmlFor="password">Senha</label>
            <div className="auth-entry__password">
              <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button
                className="auth-entry__password-toggle"
                type="button"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? (
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                    <path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.6 4.1 9.5 6-.3.7-1.1 1.8-2.3 2.9M6.2 6.2C4.1 7.5 2.9 9.4 2.5 11c.9 1.9 4.3 6 9.5 6 1 0 2-.2 2.9-.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                    <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />
                  </svg>
                )}
              </button>
            </div>
            {error && <div className="form-alert" role="alert">{error}</div>}
            <button className="auth-entry__submit" type="submit" disabled={submitting}>{submitting ? <><span className="spinner" /> Entrando…</> : <>Entrar <span className="auth-entry__submit-arrow" aria-hidden="true">→</span></>}</button>
            <div className="auth-entry__links"><Link to="/forgot-password">Esqueci minha senha</Link><Link to="/register">Criar conta</Link></div>
          </form>
          <div className="auth-entry__help"><span aria-hidden="true">i</span><p>Problemas para acessar? Fale com o administrador da sua empresa.</p></div>
        </div>
        <footer className="auth-entry__panel-footer"><span className="auth-entry__trust"><svg className="auth-entry__trust-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M10 2.25 16 4.5v4.85c0 3.7-2.45 6.45-6 8.4-3.55-1.95-6-4.7-6-8.4V4.5l6-2.25Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><path d="m7.4 9.9 1.7 1.7 3.6-3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>Seguro para o seu negócio</span><span>Feito para o dia a dia de quem empreende</span></footer>
      </section>
    </main>
  )
}
