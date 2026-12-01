import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:solar_crm_app/core/network/api_client.dart';
import 'package:solar_crm_app/models/customer_model.dart';
import 'package:solar_crm_app/providers/customer_provider.dart';
import 'package:solar_crm_app/views/admin/customers/customer_lifecycle_dialogs.dart';

void main() {
  test(
    'Customer model preserves signed refund balance and authoritative loan/refund totals',
    () {
      final customer = CustomerModel.fromJson({
        'id': 1,
        'customer_name': 'Fixture',
        'mobile_number': '9999999999',
        'total_billed_amount': '200000',
        'total_paid_amount': '220000',
        'total_balance_amount': '-15000',
        'total_refunds_paid': '5000',
        'ledger': {
          'contract_total': 200000,
          'total_received': 220000,
          'loan_disbursed': 70000,
          'refunds_paid': 5000,
          'balance': -15000,
          'refund_due': 15000,
        },
      });
      expect(customer.totalBalanceAmount, -15000);
      expect(customer.totalRefundsPaid, 5000);
      expect(customer.ledger?['loan_disbursed'], 70000);
    },
  );

  testWidgets(
    'Delete requires preview, exact name and reason and submits all confirmation fields',
    (tester) async {
      final requests = <RequestOptions>[];
      final client = ApiClient();
      client.dio = Dio(BaseOptions(baseUrl: 'https://fixture.invalid/api'));
      client.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            requests.add(request);
            handler.resolve(
              Response(
                requestOptions: request,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': request.method == 'GET'
                      ? {
                          'customer_name': 'Fixture Customer',
                          'preview_token': 'signed-preview',
                          'counts': {
                            'leads': 2,
                            'invoices': 1,
                            'files': 3,
                            'stock_transactions': 1,
                          },
                          'financial_warning': true,
                        }
                      : {'undo_days': 30},
                },
              ),
            );
          },
        ),
      );
      final provider = CustomerProvider(apiClient: client);
      final customer = CustomerModel.fromJson({
        'id': 7,
        'customer_name': 'Fixture Customer',
        'mobile_number': '9999999999',
      });
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: provider,
          child: MaterialApp(
            home: Scaffold(
              body: Builder(
                builder: (context) => TextButton(
                  onPressed: () => showCustomerDelete(context, customer),
                  child: const Text('Open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Financial records deleted'), findsOneWidget);
      final confirm = find.widgetWithText(FilledButton, 'Move to recycle bin');
      expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
      await tester.enterText(find.byType(TextField).at(0), 'Fixture Customer');
      await tester.enterText(
        find.byType(TextField).at(1),
        'Duplicate customer',
      );
      await tester.pump();
      expect(tester.widget<FilledButton>(confirm).onPressed, isNotNull);
      await tester.tap(confirm);
      await tester.pumpAndSettle();
      final deletion = requests.singleWhere((r) => r.method == 'DELETE');
      expect(deletion.path, '/customers/7');
      expect(deletion.data, {
        'confirm_name': 'Fixture Customer',
        'reason': 'Duplicate customer',
        'preview_token': 'signed-preview',
      });
    },
  );
}
