using Lamella.Components;
using Lamella.Hosting;
using Lamella.Services;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Lamella;

/// <summary>
/// Registers Lamella services with the Jellyfin host.
/// </summary>
public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        // Hosting: client assets + in-memory index.html injection.
        serviceCollection.AddSingleton<ClientAssets>();
        serviceCollection.AddSingleton<IndexHtmlCache>();
        serviceCollection.AddTransient<IStartupFilter, IndexInjectionStartupFilter>();

        // Components, layouts, data.
        serviceCollection.AddMemoryCache();
        serviceCollection.AddSingleton<ComponentRegistry>();
        serviceCollection.AddSingleton<ThemeRegistry>();
        serviceCollection.AddSingleton<JsonStore>();
        serviceCollection.AddSingleton<LayoutService>();
        serviceCollection.AddSingleton<OverrideService>();
        serviceCollection.AddSingleton<ItemMapper>();
        serviceCollection.AddSingleton<SourceResolver>();
        serviceCollection.AddSingleton<DetailService>();
        serviceCollection.AddSingleton<PageService>();
        serviceCollection.AddSingleton<BadgeService>();
        serviceCollection.AddSingleton<PreviewService>();
    }
}
