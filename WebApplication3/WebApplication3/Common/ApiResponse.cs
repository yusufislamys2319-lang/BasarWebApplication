using System.Collections;
using Microsoft.AspNetCore.Mvc;

namespace WebApplication3.Common;

/// JSON: { success, message, data }
public sealed class ApiResponse<T>
{
    public bool Success { get; init; }
    public string? Message { get; init; }
    public T? Data { get; init; }

    // Factories with automatic default messages
    public static ApiResponse<T> Ok(T data, string? message = null)
    {
        var auto = (data is IEnumerable && data is not string)
            ? DefaultMessages.OkList
            : DefaultMessages.OkSingle;
        return new() { Success = true, Message = message ?? auto, Data = data };
    }

    public static ApiResponse<T> Created(T data, string? message = null)
        => new() { Success = true, Message = message ?? DefaultMessages.Created, Data = data };

    public static ApiResponse<T> Fail(string? message = null)
        => new() { Success = false, Message = message ?? DefaultMessages.BadRequest, Data = default };
}

internal static class DefaultMessages
{
    public const string OkSingle = "Kayýt getirildi.";
    public const string OkList = "Kayýtlar getirildi.";
    public const string Created = "Kayýt oluþturuldu.";
    public const string BadRequest = "Geçersiz istek.";
    public const string NotFound = "Kayýt bulunamadý.";
    public const string Updated = "Kayýt güncellendi.";
    public const string Deleted = "Kayýt silindi.";
    public const string AddedMany = "Kayýtlar eklendi.";
}

/// Controller helpers (automatic messages)
public static class ResponseExtensions
{
    public static ActionResult<ApiResponse<T>> OkResponse<T>(this ControllerBase c, T data, string? message = null)
        => c.Ok(ApiResponse<T>.Ok(data, message));

    public static ActionResult<ApiResponse<T>> CreatedResponse<T>(this ControllerBase c, T data, string? message = null)
        => c.StatusCode(201, ApiResponse<T>.Created(data, message));

    public static ActionResult<ApiResponse<T>> CreatedAtActionResponse<T>(
        this ControllerBase c, string actionName, object? routeValues, T data, string? message = null)
        => c.CreatedAtAction(actionName, routeValues, ApiResponse<T>.Created(data, message));

    public static ActionResult<ApiResponse<T>> FailResponse<T>(this ControllerBase c, string? message = null, int statusCode = 400)
        => c.StatusCode(statusCode, ApiResponse<T>.Fail(message));

    public static ActionResult<ApiResponse<T>> NotFoundResponse<T>(this ControllerBase c, string? message = null)
        => c.NotFound(ApiResponse<T>.Fail(message ?? DefaultMessages.NotFound));

    public static ActionResult<ApiResponse<T>> UpdatedResponse<T>(this ControllerBase c, T data, string? message = null)
        => c.Ok(ApiResponse<T>.Ok(data, message ?? DefaultMessages.Updated));

    public static ActionResult<ApiResponse<object>> DeletedResponse(this ControllerBase c, string? message = null)
        => c.Ok(ApiResponse<object>.Ok(null, message ?? DefaultMessages.Deleted));

    public static ActionResult<ApiResponse<List<T>>> AddedManyResponse<T>(
        this ControllerBase c, List<T> data, string? message = null)
        => c.Ok(ApiResponse<List<T>>.Ok(data, message ?? DefaultMessages.AddedMany));
}
