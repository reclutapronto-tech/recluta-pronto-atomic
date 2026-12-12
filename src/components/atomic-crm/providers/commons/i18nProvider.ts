import { residualEnglishMessages, residualSpanishMessages } from "./residualUiMessages";
import { spanishReactAdminMessages } from "./spanishReactAdminMessages";
import { spanishSupabaseMessages } from "./spanishSupabaseMessages";

import { spanishCrmMessages } from "./spanishCrmMessages";
import { mergeTranslations } from "ra-core";
import polyglotI18nProvider from "ra-i18n-polyglot";
import englishMessages from "ra-language-english";
import frenchMessages from "ra-language-french";
import { raSupabaseEnglishMessages } from "ra-supabase-language-english";
import { raSupabaseFrenchMessages } from "ra-supabase-language-french";
import { englishCrmMessages } from "./englishCrmMessages";
import { frenchCrmMessages } from "./frenchCrmMessages";

const raSupabaseEnglishMessagesOverride = {
  "ra-supabase": {
    auth: {
      password_reset: "Check your emails for a Reset Password message.",
    },
    oauth: {
      authorize: "Authorize Application",
      authorize_details: "This application wants to access your account.",
      access_scope:
        "It will be able to read and modify your data, with the same permissions as your account.",
      approved: "Authorization Approved",
      close_tab: "You can now close this tab.",
      no_request: "No authorization request found",
    },
  },
};

const raSupabaseFrenchMessagesOverride = {
  "ra-supabase": {
    auth: {
      password_reset:
        "Consultez vos emails pour trouver le message de reinitialisation du mot de passe.",
    },
    oauth: {
      authorize: "Autoriser l'application",
      authorize_details: "Cette application souhaite accéder à votre compte.",
      access_scope:
        "Elle pourra lire et modifier vos données, avec les mêmes droits que votre compte.",
      approved: "Autorisation accordée",
      close_tab: "Vous pouvez fermer cet onglet.",
      no_request: "Aucune demande d'autorisation trouvée",
    },
  },
};

const englishCatalog = mergeTranslations(
  englishMessages,
  raSupabaseEnglishMessages,
  raSupabaseEnglishMessagesOverride,
  englishCrmMessages,
  residualEnglishMessages,
);

const frenchCatalog = mergeTranslations(
  englishCatalog,
  frenchMessages,
  raSupabaseFrenchMessages,
  raSupabaseFrenchMessagesOverride,
  frenchCrmMessages,
);

const spanishCatalog = mergeTranslations(
    englishCatalog,
    spanishReactAdminMessages,
    spanishSupabaseMessages,
    {
        "ra-supabase": {
            auth: {
                password_reset: "Revisa tu correo para restablecer tu contraseña.",
            },
            oauth: {
                authorize: "Autorizar aplicación",
                authorize_details: "Esta aplicación solicita acceso a tu cuenta.",
                access_scope: "Podrá consultar y modificar tus datos con los mismos permisos que tu cuenta.",
                approved: "Autorización aprobada",
                close_tab: "Ya puedes cerrar esta pestaña.",
                no_request: "No se encontró una solicitud de autorización",
            },
        },
    },
    spanishCrmMessages,
  residualSpanishMessages,
);

export const getInitialLocale = (): "es-MX" => "es-MX";

export const i18nProvider = polyglotI18nProvider(
  (locale) => {
    if (locale === "es-MX") {
      return spanishCatalog;
    }
    if (locale === "fr") {
      return frenchCatalog;
    }
    return englishCatalog;
  },
  getInitialLocale(),
  [
    { locale: "en", name: "English" },
    { locale: "fr", name: "Français" },
    { locale: "es-MX", name: "Español (México)" },
  ],
  { allowMissing: true },
);

export const testI18nProvider = polyglotI18nProvider(
  () => englishCatalog,
  "en",
  [{ locale: "en", name: "English" }],
  { allowMissing: true },
);
