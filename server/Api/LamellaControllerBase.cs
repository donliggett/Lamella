using System.Text.Json;
using Jellyfin.Database.Implementations.Entities;
using Lamella.Models;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Mvc;

namespace Lamella.Api;

/// <summary>Shared helpers for Lamella controllers.</summary>
[ApiController]
[Route("Lamella")]
public abstract class LamellaControllerBase : ControllerBase
{
    /// <summary>Jellyfin's user-id claim type (Jellyfin.Api.Constants.InternalClaimTypes.UserId).</summary>
    private const string UserIdClaim = "Jellyfin-UserId";

    /// <summary>Jellyfin's admin policy name (Jellyfin.Api.Constants.Policies.RequiresElevation).</summary>
    protected const string AdminPolicy = "RequiresElevation";

    protected LamellaControllerBase(IUserManager users)
    {
        Users = users;
    }

    protected IUserManager Users { get; }

    /// <summary>Writes a camelCase JSON response (Jellyfin's own serializer defaults to PascalCase).</summary>
    protected ContentResult JsonOk(object? value)
        => Content(JsonSerializer.Serialize(value, Json.Options), "application/json; charset=utf-8");

    /// <summary>Reads a camelCase JSON body with Lamella's serializer settings.</summary>
    protected async Task<T?> ReadBody<T>()
        where T : class
    {
        try
        {
            return await JsonSerializer.DeserializeAsync<T>(Request.Body, Json.Options, HttpContext.RequestAborted).ConfigureAwait(false);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>Gets the calling user, or null if the request is not authenticated as a user.</summary>
    protected User? CurrentUser()
    {
        var value = HttpContext.User.FindFirst(UserIdClaim)?.Value;
        return Guid.TryParse(value, out var id) ? Users.GetUserById(id) : null;
    }
}
