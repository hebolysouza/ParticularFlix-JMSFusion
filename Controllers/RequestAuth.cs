using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Security.Claims;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Http;

namespace Jellyfin.Plugin.JMSFusion.Controllers
{
    // Fork ParticularFlix: ajuda comum para saber QUEM esta chamando e proteger a configuracao.
    // Usa somente a identidade validada pelo Jellyfin (claims do token). O cabecalho
    // X-Emby-UserId NAO e usado aqui, porque qualquer pessoa consegue escreve-lo.
    internal static class RequestAuth
    {
        internal enum Level
        {
            Anonymous = 0,
            User = 1,
            Admin = 2
        }

        private static string? ClaimValue(HttpContext? ctx, string type)
            => ctx?.User?.Claims?.FirstOrDefault(c =>
                string.Equals(c.Type, type, StringComparison.OrdinalIgnoreCase))?.Value;

        internal static bool IsApiKeyRequest(HttpContext? ctx)
            => string.Equals(ClaimValue(ctx, "Jellyfin-IsApiKey"), "true", StringComparison.OrdinalIgnoreCase);

        internal static bool TryGetAuthenticatedUserId(HttpContext? ctx, out Guid userId)
        {
            userId = Guid.Empty;
            return Guid.TryParse(ClaimValue(ctx, "Jellyfin-UserId"), out userId) && userId != Guid.Empty;
        }

        internal static Level GetLevel(HttpContext? ctx, IUserManager users)
        {
            if (IsApiKeyRequest(ctx))
            {
                return Level.Admin;
            }

            if (!TryGetAuthenticatedUserId(ctx, out var userId))
            {
                return Level.Anonymous;
            }

            var user = users.GetUserById(userId);
            if (user is null)
            {
                return Level.Anonymous;
            }

            var isAdmin = user.Permissions.Any(p => p.Kind == PermissionKind.IsAdministrator && p.Value);
            return isAdmin ? Level.Admin : Level.User;
        }

        private static JMSFusionConfiguration ShallowCopy(JMSFusionConfiguration source)
        {
            var copy = new JMSFusionConfiguration();
            foreach (var prop in typeof(JMSFusionConfiguration).GetProperties(BindingFlags.Public | BindingFlags.Instance))
            {
                if (!prop.CanRead || !prop.CanWrite || prop.GetIndexParameters().Length > 0)
                {
                    continue;
                }

                try
                {
                    prop.SetValue(copy, prop.GetValue(source));
                }
                catch
                {
                }
            }

            return copy;
        }

        // Fork ParticularFlix 4.0.0.18: versao enxuta para as telas da home, do player e dos ajustes
        // (/JMSFusion/config). O administrador recebia a configuracao inteira a cada carga: layouts salvos de todos
        // os usuarios, listas, pedidos, trilha de auditoria e o hash do PIN. Nenhuma tela le estes campos por esta
        // rota; cada recurso tem a sua. A original nunca e alterada.
        internal static JMSFusionConfiguration ForBrowser(JMSFusionConfiguration source, Level level)
        {
            var copy = Redact(source, level);
            if (ReferenceEquals(copy, source))
            {
                copy = ShallowCopy(source);
            }

            copy.GlobalUserSettingsJson = "{}";
            copy.GlobalUserSettingsJsonDesktop = "{}";
            copy.GlobalUserSettingsJsonMobile = "{}";
            copy.GlobalUserSettingsPreviousJsonDesktop = string.Empty;
            copy.GlobalUserSettingsPreviousJsonMobile = string.Empty;
            copy.UserSettingsSnapshots = new();
            copy.UserSettingsAudit = new();
            copy.WatchlistEntries = new();
            copy.WatchlistShares = new();
            copy.WatchlistHistoryEntries = new();
            copy.ItemComments = new();
            copy.SerrRequests = new();
            copy.AccessCacheGenerations = new();
            copy.ParentalPinHash = null;
            copy.ParentalPinSalt = null;
            return copy;
        }

        // Devolve uma copia da configuracao sem os segredos. A original nunca e alterada.
        internal static JMSFusionConfiguration Redact(JMSFusionConfiguration source, Level level)
        {
            if (level == Level.Admin)
            {
                return source;
            }

            var copy = ShallowCopy(source);

            copy.JFApiKey = string.Empty;
            copy.SerrApiKey = string.Empty;
            copy.ArrSonarrApiKey = string.Empty;
            copy.ArrSonarr4KApiKey = string.Empty;
            copy.ArrRadarrApiKey = string.Empty;
            copy.ArrRadarr4KApiKey = string.Empty;
            copy.ParentalPinHash = null;
            copy.ParentalPinSalt = null;
            copy.AccessProfiles = new();

            // Fork ParticularFlix: dados de OUTROS usuarios e enderecos internos tambem nao saem para
            // usuario comum. Antes qualquer conta logada recebia aqui as listas, comentarios, pedidos
            // e o layout salvo de todo mundo, alem dos enderecos da rede interna (Seerr, Sonarr, Radarr).
            // O navegador nao le estes campos da configuracao: cada recurso tem a propria rota, que
            // filtra pelo usuario. Os campos voltam vazios e o administrador continua vendo tudo.
            copy.WatchlistEntries = new();
            copy.WatchlistShares = new();
            copy.WatchlistHistoryEntries = new();
            copy.ItemComments = new();
            copy.SerrRequests = new();
            copy.ParentalPinRules = new();
            copy.UserSettingsSnapshots = new();
            // 4.0.0.18: a trilha de auditoria (nomes, IPs e navegadores) tambem e so do administrador.
            copy.UserSettingsAudit = new();
            copy.AccessCacheGenerations = new();
            copy.GlobalUserSettingsPreviousJsonDesktop = string.Empty;
            copy.GlobalUserSettingsPreviousJsonMobile = string.Empty;
            copy.ScriptDirectory = string.Empty;
            copy.JFBase = string.Empty;
            copy.SerrBaseUrl = string.Empty;
            copy.ArrSonarrBaseUrl = string.Empty;
            copy.ArrSonarr4KBaseUrl = string.Empty;
            copy.ArrRadarrBaseUrl = string.Empty;
            copy.ArrRadarr4KBaseUrl = string.Empty;
            copy.ArrSonarrRootFolderPath = string.Empty;
            copy.ArrSonarr4KRootFolderPath = string.Empty;
            copy.ArrRadarrRootFolderPath = string.Empty;
            copy.ArrRadarr4KRootFolderPath = string.Empty;

            if (level == Level.Anonymous)
            {
                copy.TmdbApiKey = string.Empty;
            }

            return copy;
        }
    }
}
