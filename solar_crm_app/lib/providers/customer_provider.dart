import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../core/constants/api_constants.dart';
import '../core/network/api_client.dart';
import '../models/customer_model.dart';
import 'auth_provider.dart';

class CustomerProvider extends ChangeNotifier {
  final ApiClient apiClient;

  CustomerProvider({required this.apiClient}) {
    AuthProvider.registerResetCallback(reset);
  }

  void reset() {
    _customers = [];
    _stats = null;
    _isLoading = false;
    _errorMessage = null;
    _searchQuery = "";
    _selectedRequirement = "All";
    _selectedCity = "";
    _selectedCustomerDetail = null;
    _isLoadingDetail = false;
    notifyListeners();
  }

  List<CustomerModel> _customers = [];
  CustomerStats? _stats;
  bool _isLoading = false;
  String? _errorMessage;

  String _searchQuery = "";
  String _selectedRequirement = "All";
  String _selectedCity = "";

  Customer360Detail? _selectedCustomerDetail;
  bool _isLoadingDetail = false;

  List<CustomerModel> get customers => _customers;
  CustomerStats? get stats => _stats;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  String get searchQuery => _searchQuery;
  String get selectedRequirement => _selectedRequirement;
  String get selectedCity => _selectedCity;

  Customer360Detail? get selectedCustomerDetail => _selectedCustomerDetail;
  bool get isLoadingDetail => _isLoadingDetail;

  /// Fetch all customers with query filters
  Future<void> fetchCustomers({
    bool isRefresh = false,
    String? search,
    String? city,
    String? requirement,
  }) async {
    if (search != null) _searchQuery = search;
    if (city != null) _selectedCity = city;
    if (requirement != null) _selectedRequirement = requirement;

    if (!isRefresh && _customers.isNotEmpty) {
      // Background reload
    } else {
      _isLoading = true;
      _errorMessage = null;
      notifyListeners();
    }

    try {
      final queryParams = <String, dynamic>{};
      if (_searchQuery.trim().isNotEmpty) {
        queryParams['search'] = _searchQuery.trim();
      }
      if (_selectedCity.trim().isNotEmpty) {
        queryParams['city'] = _selectedCity.trim();
      }
      if (_selectedRequirement.isNotEmpty && _selectedRequirement != "All") {
        queryParams['requirement'] = _selectedRequirement;
      }

      final response = await apiClient.dio.get(
        ApiConstants.customers,
        queryParameters: queryParams,
      );

      final resData = response.data;
      if (resData['success'] == true) {
        final list = (resData['data'] as List? ?? [])
            .map((e) => CustomerModel.fromJson(e as Map<String, dynamic>))
            .toList();

        _customers = list;
        if (resData['stats'] != null) {
          _stats = CustomerStats.fromJson(resData['stats']);
        }
        _errorMessage = null;
      } else {
        _errorMessage = resData['message'] ?? 'Failed to load customers.';
      }
    } on DioException catch (e) {
      if (e.response?.data is Map && e.response?.data['message'] != null) {
        _errorMessage = e.response?.data['message'];
      } else {
        _errorMessage = 'Network connection error. Pull down to refresh.';
      }
    } catch (e) {
      _errorMessage = 'An unexpected error occurred: $e';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  /// Fetch single customer 360° profile
  Future<Customer360Detail?> fetchCustomerById(int id) async {
    _isLoadingDetail = true;
    _selectedCustomerDetail = null;
    notifyListeners();

    try {
      final response = await apiClient.dio.get("${ApiConstants.customers}/$id");
      final resData = response.data;
      if (resData['success'] == true && resData['data'] != null) {
        _selectedCustomerDetail = Customer360Detail.fromJson(resData['data']);
        _isLoadingDetail = false;
        notifyListeners();
        return _selectedCustomerDetail;
      }
    } catch (e) {
      debugPrint("fetchCustomerById error: $e");
    } finally {
      _isLoadingDetail = false;
      notifyListeners();
    }
    return null;
  }

  /// Create Customer Manually
  Future<Map<String, dynamic>> createCustomer(Map<String, dynamic> data) async {
    try {
      final response = await apiClient.dio.post(
        ApiConstants.customers,
        data: data,
      );
      final resData = response.data;
      if (resData['success'] == true) {
        await fetchCustomers(isRefresh: true);
        return {
          'success': true,
          'message': resData['message'] ?? 'Customer created successfully.',
        };
      } else {
        return {
          'success': false,
          'message': resData['message'] ?? 'Failed to create customer.',
        };
      }
    } on DioException catch (e) {
      final msg = e.response?.data is Map && e.response?.data['message'] != null
          ? e.response?.data['message']
          : 'Failed to create customer.';
      return {
        'success': false,
        'message': msg,
        if (e.response?.data is Map) 'code': e.response?.data['code'],
        if (e.response?.data is Map)
          'duplicates': e.response?.data['duplicates'],
      };
    } catch (e) {
      return {'success': false, 'message': 'An error occurred: $e'};
    }
  }

  /// Update Customer
  Future<Map<String, dynamic>> updateCustomer(
    int id,
    Map<String, dynamic> data,
  ) async {
    try {
      final response = await apiClient.dio.put(
        "${ApiConstants.customers}/$id",
        data: data,
      );
      final resData = response.data;
      if (resData['success'] == true) {
        await fetchCustomers(isRefresh: true);
        return {
          'success': true,
          'message': resData['message'] ?? 'Customer updated successfully.',
        };
      } else {
        return {
          'success': false,
          'message': resData['message'] ?? 'Failed to update customer.',
        };
      }
    } on DioException catch (e) {
      final msg = e.response?.data is Map && e.response?.data['message'] != null
          ? e.response?.data['message']
          : 'Failed to update customer.';
      return {
        'success': false,
        'message': msg,
        if (e.response?.data is Map) 'code': e.response?.data['code'],
        if (e.response?.data is Map)
          'duplicates': e.response?.data['duplicates'],
      };
    } catch (e) {
      return {'success': false, 'message': 'An error occurred: $e'};
    }
  }

  Future<dynamic> customerRequest(
    String method,
    String route, {
    Map<String, dynamic>? body,
  }) async {
    try {
      final response = await apiClient.dio.request(
        '${ApiConstants.customers}/$route',
        data: body,
        options: Options(method: method),
      );
      if (response.data['success'] != true) {
        throw Exception(
          response.data['message'] ?? 'Customer operation failed.',
        );
      }
      return response.data['data'];
    } on DioException catch (e) {
      throw Exception(
        e.response?.data is Map
            ? e.response?.data['message'] ?? 'Customer operation failed.'
            : 'Network error. Refresh before retrying.',
      );
    }
  }

  Future<Uint8List> exportCustomer(int id, String format) async {
    final response = await apiClient.dio.get<List<int>>(
      '${ApiConstants.customers}/$id/export',
      queryParameters: {'format': format},
      options: Options(responseType: ResponseType.bytes),
    );
    return Uint8List.fromList(response.data ?? []);
  }

  /// Delete Customer
  Future<Map<String, dynamic>> deleteCustomer(
    int id, {
    required String confirmName,
    required String reason,
    required String previewToken,
  }) async {
    try {
      final response = await apiClient.dio.delete(
        "${ApiConstants.customers}/$id",
        data: {
          'confirm_name': confirmName,
          'reason': reason,
          'preview_token': previewToken,
        },
      );
      final resData = response.data;
      if (resData['success'] == true) {
        _customers.removeWhere((c) => c.id == id);
        notifyListeners();
        return {'success': true, 'message': 'Customer deleted successfully.'};
      } else {
        return {
          'success': false,
          'message': resData['message'] ?? 'Failed to delete customer.',
        };
      }
    } on DioException catch (e) {
      final msg = e.response?.data is Map && e.response?.data['message'] != null
          ? e.response?.data['message']
          : 'Failed to delete customer.';
      return {
        'success': false,
        'message': msg,
        if (e.response?.data is Map) 'code': e.response?.data['code'],
        if (e.response?.data is Map)
          'duplicates': e.response?.data['duplicates'],
      };
    } catch (e) {
      return {'success': false, 'message': 'An error occurred: $e'};
    }
  }
}
