import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:solar_crm_app/core/network/api_client.dart';
import 'package:solar_crm_app/models/lead_model.dart';
import 'package:solar_crm_app/providers/lead_provider.dart';
import 'package:solar_crm_app/views/admin/leads/schedule_survey_sheet.dart';

void main() {
  testWidgets(
    'engineer selection checks server availability and requires a time before booking',
    (tester) async {
      final client = ApiClient();
      client.dio.interceptors.clear();
      final requests = <RequestOptions>[];
      client.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            requests.add(options);
            handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': options.path.endsWith('engineers')
                      ? [
                          {'id': 4, 'full_name': 'Site Engineer'},
                        ]
                      : {
                          'booked_times': ['10:00'],
                        },
                },
              ),
            );
          },
        ),
      );
      final provider = LeadProvider(apiClient: client);
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: provider,
          child: MaterialApp(
            home: Scaffold(
              body: ScheduleSurveySheet(
                lead: LeadModel(
                  id: 12,
                  leadCode: 'L12',
                  customerName: 'Customer',
                  mobileNumber: '9876543210',
                  requiredKw: 5,
                  status: 'Qualified',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Site Engineer').last);
      await tester.pumpAndSettle();
      expect(requests.last.path, '/surveys/availability');
      expect(requests.last.queryParameters['lead_id'], 12);
      expect(requests.last.queryParameters['engineer_id'], '4');
      expect(find.text('Booked times: 10:00'), findsOneWidget);
      expect(requests.where((r) => r.method == 'POST'), isEmpty);
      expect(tester.takeException(), isNull);
    },
  );
}
