const MESSAGES: Record<string, Record<string, string>> = {
  "email not verified": {
    en: "Your email is not verified yet. Check the verification email you received, or request another one.",
    ko: "이메일 인증이 완료되지 않았습니다. 받은 인증 메일을 확인하거나 인증 메일을 다시 요청해 주세요.",
    ja: "メール認証が完了していません。届いた認証メールを確認するか、認証メールを再送してください。",
    fr: "Votre email n'est pas encore verifie. Ouvrez l'email de verification, ou demandez-en un nouveau.",
    "zh-Hans": "邮箱尚未验证。请查看验证邮件，或重新请求一封。",
    "zh-Hant": "電子郵件尚未驗證。請查看驗證郵件，或重新索取一封。",
  },
  "user exists": {
    en: "This account is already registered. Sign in, or finish verifying your email.",
    ko: "이미 가입된 계정입니다. 로그인하거나 이메일 인증을 완료해 주세요.",
    ja: "このアカウントは既に登録されています。ログインするか、メール認証を完了してください。",
    fr: "Ce compte existe deja. Connectez-vous, ou terminez la verification de l'email.",
    "zh-Hans": "该账号已注册。请登录，或完成邮箱验证。",
    "zh-Hant": "此帳號已註冊。請登入，或完成電子郵件驗證。",
  },
  "invalid credentials": {
    en: "The email, password, or account type does not match.",
    ko: "이메일, 비밀번호 또는 회원 유형이 올바르지 않습니다.",
    ja: "メール、パスワード、または会員種別が正しくありません。",
    fr: "L'email, le mot de passe ou le type de compte ne correspond pas.",
    "zh-Hans": "邮箱、密码或会员类型不正确。",
    "zh-Hant": "電子郵件、密碼或會員類型不正確。",
  },
  "invalid verification link": {
    en: "This verification link is invalid.",
    ko: "유효하지 않은 인증 링크입니다.",
    ja: "無効な認証リンクです。",
    fr: "Ce lien de verification est invalide.",
    "zh-Hans": "验证链接无效。",
    "zh-Hant": "驗證連結無效。",
  },
  "expired verification link": {
    en: "This verification link has expired. Request a new verification email.",
    ko: "인증 링크가 만료되었습니다. 인증 메일을 다시 요청해 주세요.",
    ja: "認証リンクの有効期限が切れました。認証メールを再送してください。",
    fr: "Ce lien de verification a expire. Demandez un nouvel email.",
    "zh-Hans": "验证链接已过期。请重新请求验证邮件。",
    "zh-Hant": "驗證連結已過期。請重新索取驗證郵件。",
  },
  "failed to send email": {
    en: "We could not send the verification email. Please try again shortly.",
    ko: "인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.",
    ja: "認証メールを送信できませんでした。しばらくしてから再試行してください。",
    fr: "L'email de verification n'a pas pu etre envoye. Veuillez reessayer dans un instant.",
    "zh-Hans": "验证邮件未能发送。请稍后再试。",
    "zh-Hant": "驗證郵件未能寄出。請稍後再試。",
  },
  "verification email send failed": {
    en: "We could not send the verification email. Please try again shortly.",
    ko: "인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.",
    ja: "認証メールを送信できませんでした。しばらくしてから再試行してください。",
    fr: "L'email de verification n'a pas pu etre envoye. Veuillez reessayer dans un instant.",
    "zh-Hans": "验证邮件未能发送。请稍后再试。",
    "zh-Hant": "驗證郵件未能寄出。請稍後再試。",
  },
  "verification server error": {
    en: "We could not complete verification because of a server error. Please try again shortly.",
    ko: "인증 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
    ja: "認証処理中にエラーが発生しました。しばらくしてから再試行してください。",
    fr: "La verification a echoue a cause d'une erreur serveur. Veuillez reessayer dans un instant.",
    "zh-Hans": "验证时发生服务器错误。请稍后再试。",
    "zh-Hant": "驗證時發生伺服器錯誤。請稍後再試。",
  },
  verified: {
    en: "Email verified. You can now sign in.",
    ko: "이메일 인증이 완료되었습니다. 이제 로그인할 수 있습니다.",
    ja: "メール認証が完了しました。ログインできます。",
    fr: "Email verifie. Vous pouvez maintenant vous connecter.",
    "zh-Hans": "邮箱已验证。现在可以登录。",
    "zh-Hant": "電子郵件已驗證。現在可以登入。",
  },
};

export function authErrorMessage(code: string, lang: string): string | null {
  const row = MESSAGES[code];
  if (!row) return null;
  return row[lang] ?? row.en;
}
