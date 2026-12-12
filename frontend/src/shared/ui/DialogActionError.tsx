import styles from './DialogActionError.module.css'

export function DialogActionError({ message }: { message: string }) {
  return <div className={`${styles.alert} form-alert`} role="alert" aria-live="assertive">{message}</div>
}
