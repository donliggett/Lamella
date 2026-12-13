using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace Lamella.Hosting;

/// <summary>
/// Serves jellyfin-web's index.html with the Lamella loader injected.
/// Runs ahead of Jellyfin's own pipeline, so the request path still includes any configured base URL.
/// </summary>
public sealed class IndexInjectionStartupFilter : IStartupFilter
{
    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            app.Use(async (ctx, nextMiddleware) =>
            {
                if (!IsIndexRequest(ctx.Request) || Plugin.Instance?.Configuration.Enabled != true)
                {
                    await nextMiddleware().ConfigureAwait(false);
                    return;
                }

                var cache = ctx.RequestServices.GetRequiredService<IndexHtmlCache>();
                var entry = cache.Get();
                if (entry is null)
                {
                    await nextMiddleware().ConfigureAwait(false);
                    return;
                }

                var headers = ctx.Response.Headers;
                headers.CacheControl = "no-cache";
                headers.ETag = entry.ETag;
                ctx.Response.ContentType = "text/html; charset=utf-8";

                if (ctx.Request.Headers.IfNoneMatch == entry.ETag)
                {
                    ctx.Response.StatusCode = StatusCodes.Status304NotModified;
                    return;
                }

                ctx.Response.ContentLength = entry.Content.Length;
                if (HttpMethods.IsHead(ctx.Request.Method))
                {
                    return;
                }

                await ctx.Response.Body.WriteAsync(entry.Content, ctx.RequestAborted).ConfigureAwait(false);
            });

            next(app);
        };
    }

    private static bool IsIndexRequest(HttpRequest request)
    {
        if (!HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method))
        {
            return false;
        }

        var path = request.Path.Value;
        return path is not null
            && (path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
                || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase));
    }
}
